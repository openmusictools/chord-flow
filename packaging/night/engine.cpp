// Offline DSP port of LV-Chordia and Beat This! JS. See public/{lv,beat}/THIRD_PARTY_NOTICES.md.
// Includes librosa tuning (ISC), audiorective spectral routines (MIT) and madmom DBN (BSD).
#include <vector>
#include <algorithm>
#include <cmath>
#include <cstring>
#include <limits>
#include <stdexcept>
#include <cstdint>
using namespace std;
using F=vector<float>;
constexpr double pi=3.141592653589793;
struct FFT{
 int n; vector<double> re,im,c,s,win; vector<int> rev;
 FFT(int n):n(n),re(n),im(n),c(n),s(n),win(n),rev(n){
  for(int i=0;i<n;i++){
   c[i]=cos(2*pi*i/n);s[i]=-sin(2*pi*i/n);win[i]=.5-.5*c[i];
   rev[i]=(rev[i>>1]>>1)|((i&1)*(n/2));
  }
 }
 void run(const float*x,int len,int center,bool hann,bool reflect=false){
  for(int i=0;i<n;i++){
   int j=center-n/2+i;
   if(reflect&&(j<0||j>=len)){int m=2*(len-1);j=(j%m+m)%m;if(j>=len)j=m-j;}
   re[rev[i]]=j<0||j>=len?0:x[j]*(hann?win[i]:1.);im[i]=0;
  }
  for(int h=1;h<n;h*=2)for(int k=0;k<n;k+=2*h)for(int j=0;j<h;j++){
   int a=k+j,b=a+h,w=j*n/(h*2);
   double r=c[w]*re[b]-s[w]*im[b],q=c[w]*im[b]+s[w]*re[b];
   re[b]=re[a]-r;im[b]=im[a]-q;re[a]+=r;im[a]+=q;
  }
 }
};
extern "C" int tuning(const float*x,int len){
 FFT fft(2048);F mag(1025),level;vector<int> bins;
 for(int at=0;at<=len;at+=512){
  fft.run(x,len,at,true);
  for(int k=0;k<=1024;k++)mag[k]=hypot(double(float(fft.re[k])),double(float(fft.im[k])));
  float threshold=.1**max_element(mag.begin(),mag.end());
  for(int k=14;k<372;k++){
   float l=mag[k-1],m=mag[k],r=mag[k+1];
   if(!(m>threshold&&m>l&&m>=r))continue;
   double a=(r+l)-2.*m,b=(r-l)/2.;
   float shift=abs(b)>=abs(a)?0:-b/a,pitch=(k+double(shift))*22050/2048;
   float residual=fmodf(36.f*float(log2(double(float(pitch/27.5)))),1.f);
   if(residual>=.5f)residual-=1;
   bins.push_back(clamp(int(floor((residual+.5)*100)),0,99));
   level.push_back(m+float(.5*b)*shift);
  }
 }
 if(level.empty())return 50;
 F sorted=level;sort(sorted.begin(),sorted.end());int n=level.size(),h[100]={};
 float med=(sorted[(n-1)/2]+sorted[n/2])*.5f;
 for(int i=0;i<n;i++)if(level[i]>=med)h[bins[i]]++;
 return max_element(h,h+100)-h;
}
template<class T>vector<T> take(const uint8_t*&ptr,int n){
 vector<T> a(n);memcpy(a.data(),ptr,n*sizeof(T));ptr+=n*sizeof(T);return a;
}
extern "C" void cqt(const float*x,int len,const uint8_t*plan,const float*taps,float*out){
 const int frames=1+len/512;
 F down;
 for(int stage=0;stage<8;stage++){
  if(stage){
   F y((len+1)/2);
   for(int i=0;i<int(y.size());i++){
    float sums[4]={};
    for(int j=max(-512,-2*i);j<=min(512,len-1-2*i);j++)sums[(j+512)&3]+=x[2*i+j]*taps[j+512];
    y[i]=(sums[0]+sums[1])+(sums[2]+sums[3]);
   }
   down.swap(y);len=down.size();x=down.data();
  }
  auto h=take<int>(plan,5);int size=h[0],hop=h[1],start=h[2],rows=h[3],nz=h[4];
  auto idx=take<uint16_t>(plan,nz);auto ptr=take<int>(plan,rows+1);
  auto ar=take<float>(plan,nz),ai=take<float>(plan,nz);auto den=take<double>(plan,rows);
  FFT fft(size);
  for(int t=0;t<frames;t++){
   fft.run(x,len,t*hop,stage==0);
   for(int r=0;r<rows;r++){
    float re=0,im=0;
    for(int j=ptr[r];j<ptr[r+1];j++){
     int k=idx[j];float u=fft.re[k],v=fft.im[k];
     if(!stage){u=hypot(double(u),double(v));v=0;}
     re+=ar[j]*u-ai[j]*v;im+=ar[j]*v+ai[j]*u;
    }
    out[t*288+start+r]=hypot(double(float(re/den[r])),double(float(im/den[r])));
   }
  }
 }
}
extern "C" void mel(const float*x,int len,float*out){
 FFT fft(1024);double edge[130];
 double factor=log(6.4)/27,lo=.45,hi=15+log(11.)/factor;
 for(int i=0;i<130;i++){
  double m=lo+(hi-lo)*i/129;edge[i]=m<15?m*(200./3):1000*exp(factor*(m-15));
 }
 vector<vector<pair<int,double>>> weights(128);
 for(int m=0;m<128;m++)for(int k=0;k<=512;k++){
  double hz=k*22050./1024,w=min((hz-edge[m])/(edge[m+1]-edge[m]),(edge[m+2]-hz)/(edge[m+2]-edge[m+1]));
  if(w>0)weights[m].emplace_back(k,w);
 }
 for(int at=0;at<=len;at+=441){
  fft.run(x,len,at,true,true);
  for(int k=0;k<=512;k++)fft.re[k]=hypot(fft.re[k],fft.im[k])/32;
  for(auto &filter:weights){
   double sum=0;for(auto [k,w]:filter)sum+=w*fft.re[k];
   *out++=log1p(1000*sum);
  }
 }
}
// Sparse Viterbi: every transition is either a stay or comes from the global best.
extern "C" void chords(const float*pred,int n,const int*dict,int count,int*out){
 int widths[]={73,13,4,4,3,3};
 F prev(count,-INFINITY),next(count),logs(100);
 vector<uint8_t> back((size_t(n)*count+7)/8);
 vector<int> best(n);
 for(int t=0;t<n;t++){
  int base=0;
  for(int width:widths){
   for(int k=0;k<width;k++)logs[base+k]=log(double(pred[base*n+t*width+k]));
   base+=width;
  }
  for(int c=0;c<count;c++){
   float obs=0;int off=0;
   for(int h=0;h<6;h++){
    int j=dict[c*6+h]+(h==1?1:0);
    if(j>=0)obs+=logs[off+j];
    off+=widths[h];
   }
   if(!t){next[c]=c==0?obs:-INFINITY;continue;}
   float change=prev[best[t-1]]-30.f;
   if(prev[c]<=change){size_t pos=size_t(t)*count+c;back[pos/8]|=1<<(pos%8);}
   next[c]=max(prev[c],change)+obs;
  }
  prev.swap(next);best[t]=max_element(prev.begin(),prev.end())-prev.begin();
 }
 int state=best.back();
 for(int t=n-1;t>=0;t--){
  out[t]=state;size_t pos=size_t(t)*count+state;
  if(t&&(back[pos/8]&(1<<(pos%8))))state=best[t-1];
 }
}
// Beat This! DBN. See public/beat/dbn.js and the madmom BSD attribution.
extern "C" void rhythm(const float*p,int total,int*out){
 vector<double> a(total),d(total);
 int first=-1,last=-1;
 auto sigmoid=[](double v){return .99999/(1+exp(-v))+.000005;};
 for(int t=0;t<total;t++){
  d[t]=sigmoid(p[total+t]);a[t]=max(.000005,sigmoid(p[t])-d[t]);out[t]=0;
  if(a[t]>=.05||d[t]>=.05){if(first<0)first=t;last=t;}
 }
 if(first<0)return;
 double score=-INFINITY;
 vector<int> densityPath(total);
 for(int beats:{3,4}){
  vector<int> density,branch,starts,ends;
  for(int b=0;b<beats;b++)for(int interval=14;interval<=55;interval++){
   starts.push_back(density.size());
   for(int k=0;k<interval;k++){
    branch.push_back(k?-1:int(starts.size()-1));
    density.push_back(k*16<interval?(b?1:2):0);
   }
   ends.push_back(density.size()-1);
  }
  int branches=starts.size(),states=density.size();
  vector<vector<pair<int,double>>> incoming(branches);
  for(int i=0;i<branches;i++){
   double row[42],sum=0;
   for(int j=0;j<42;j++){
    double prob=exp(-100*abs(double(j+14)/(14+i%42)-1));
    row[j]=prob<=numeric_limits<double>::epsilon()?0:prob;sum+=row[j];
   }
   for(int j=0;j<42;j++)if(row[j])incoming[((i/42+1)%beats)*42+j].emplace_back(ends[i],log(row[j]/sum));
  }
  vector<uint16_t> back(size_t(last-first+1)*branches);
  vector<double> prev(states,log(1./states)),next(states);
  for(int t=first;t<=last;t++){
   double obs[]={log((1-(a[t]+d[t]))/15),log(a[t]),log(d[t])};
   for(int i=1;i<states;i++)next[i]=prev[i-1]+obs[density[i]];
   for(int k=0;k<branches;k++){
    int s=starts[k],source=0;double best=-INFINITY;
    for(auto [i,cost]:incoming[k]){
     double value=prev[i]+cost+obs[density[s]];
     if(value>best){best=value;source=i;}
    }
    next[s]=best;back[(t-first)*branches+k]=source;
   }
   prev.swap(next);
  }
  int s=max_element(prev.begin(),prev.end())-prev.begin();
  if(prev[s]<=score)continue;
  score=prev[s];
  for(int t=last;t>=first;t--){
   densityPath[t]=density[s];
   s=branch[s]<0?s-1:back[(t-first)*branches+branch[s]];
  }
 }
 for(int t=first;t<=last;){
  if(!densityPath[t]){t++;continue;}
  int peak=t;
  while(t<=last&&densityPath[t]){
   if(max(a[t],d[t])>max(a[peak],d[peak]))peak=t;
   t++;
  }
  out[peak]=densityPath[peak];
 }
}
extern "C" void resample(const float*x,int n,int rate,float*y,int m){
 if(rate==22050){copy(x,x+min(n,m),y);return;}
 // Normalized Blackman-windowed sinc with 1024 fractional phases.
 constexpr int radius=48;
 const double cutoff=min(1.,22050./rate)*.95;
 F table(1024*2*radius);
 for(int phase=0;phase<1024;phase++){
  double total=0;
  for(int j=-radius+1;j<=radius;j++){
   double u=pi*(j-phase/1024.);
   double w=(u==0?cutoff:sin(cutoff*u)/u)*(.42+.5*cos(u/radius)+.08*cos(2*u/radius));
   table[phase*radius*2+j+radius-1]=w;total+=w;
  }
  for(int j=0;j<2*radius;j++)table[phase*radius*2+j]/=total;
 }
 for(int i=0;i<m;i++){
  int64_t pos=(int64_t(i)*rate*1024+11025)/22050;int start=(pos>>10)-radius+1;
  auto w=table.data()+(pos%1024)*2*radius;
  double sum=0;
  for(int j=max(0,-start);j<min(radius*2,n-start);j++)sum+=w[j]*x[start+j];
  y[i]=sum;
 }
}
#ifdef __ANDROID__
#include <jni.h>
#define JNI(name) Java_org_openmusictools_chordflow_NightDSP_##name
#define PTR(T,b) static_cast<T*>(env->GetDirectBufferAddress(b))
extern "C" JNIEXPORT jint JNICALL JNI(run)(JNIEnv*env,jobject,jint op,jobject input,jint n,jobject aux,jobject extra,jobject output,jint size){
 try{
  auto x=PTR(float,input);auto y=PTR(float,output);
  switch(op){
   case 0:return tuning(x,n);
   case 1:cqt(x,n,PTR(uint8_t,aux),PTR(float,extra),y);break;
   case 2:mel(x,n,y);break;
   case 3:chords(x,n,PTR(int,aux),size,PTR(int,output));break;
   case 4:rhythm(x,n,PTR(int,output));break;
   default:resample(x,n,op,y,size);
  }
  return 0;
 }catch(...){env->ThrowNew(env->FindClass("java/lang/IllegalStateException"),"Native analysis memory exhausted");return -1;}
}
#endif
