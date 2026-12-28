use ort::{session::Session,value::Tensor};
use std::{path::{Path,PathBuf},sync::Mutex};
use tauri::{ipc::{Request,InvokeBody,Response},Manager,Emitter};
static ENGINE:Mutex<Option<(i32,i32,Session)>>=Mutex::new(None);
static OPEN:Mutex<Vec<String>>=Mutex::new(Vec::new());
const AUDIO:&[&str]=&["mp3","wav","flac","m4a","ogg","opus"];

fn infer(bytes:&[u8])->Result<Vec<u8>,Box<dyn std::error::Error>>{
 if bytes.len()<8{return Err("header".into())}
 let id=i32::from_le_bytes(bytes[0..4].try_into()?);
 let kind=i32::from_le_bytes(bytes[4..8].try_into()?);
 let mut guard=ENGINE.lock().map_err(|_|"engine")?;
 if kind==0{
   if guard.as_ref().is_some_and(|e|e.0==id){*guard=None}
   return Ok(vec![])
 }
 let width=match kind{1=>288,2=>128,_=>return Err("model".into())};
 let rows=(bytes.len()-8)/(width*4);
 if !(1..=1536).contains(&rows)||bytes.len()!=8+rows*width*4{return Err("shape".into())}
 if !guard.as_ref().is_some_and(|e|e.0==id&&e.1==kind){
   *guard=None;
   let model:&[u8]=if kind==1{include_bytes!("../../public/lv/lv_chordia.onnx")}else{include_bytes!("../../public/beat/small.onnx")};
   let session=Session::builder()?.with_intra_threads(2)?.with_memory_pattern(false)?.commit_from_memory(model)?;
   *guard=Some((id,kind,session));
 }
 let data:Vec<f32>=bytes[8..].chunks_exact(4).map(|b|f32::from_le_bytes(b.try_into().unwrap())).collect();
 let dims=if kind==1{vec![rows,width]}else{vec![1,rows,width]};
 let input=Tensor::from_array((dims,data.into_boxed_slice()))?;
 let results=guard.as_mut().unwrap().2.run(ort::inputs![input])?;
 let keys:&[&str]=if kind==1{&["triad","bass","seventh","ninth","eleventh","thirteenth"]}else{&["beat","downbeat"]};
 let mut out=id.to_le_bytes().to_vec();
 for key in keys{
  for f in results[*key].try_extract_tensor::<f32>()?.1{out.extend_from_slice(&f.to_le_bytes())}
 }
 Ok(out)
}
#[tauri::command]
async fn flow_infer(request:Request<'_>)->Result<Response,String>{
 let InvokeBody::Raw(bytes)=request.body() else{return Err("binary input required".into())};
 let data=bytes.clone();
 tauri::async_runtime::spawn_blocking(move||infer(&data).map(Response::new).map_err(|e|e.to_string())).await.map_err(|e|e.to_string())?
}
fn allowed(path:&Path)->bool{
 path.is_file()&&path.extension().and_then(|s|s.to_str()).is_some_and(|ext|AUDIO.iter().any(|x|x.eq_ignore_ascii_case(ext)))
}
fn remember(app:&tauri::AppHandle,paths:Vec<PathBuf>)->Result<Vec<String>,String>{
 let store=app.path().app_local_data_dir().map_err(|e|e.to_string())?;
 std::fs::create_dir_all(&store).map_err(|e|e.to_string())?;
 let store=store.join("sources.json");
 let mut known:Vec<String>=serde_json::from_slice(&std::fs::read(&store).unwrap_or_default()).unwrap_or_default();
 let mut selected=vec![];
 for path in paths{
  if !allowed(&path){continue}
  let s=path.to_string_lossy().to_string();
  if !known.contains(&s){known.push(s.clone())}
  selected.push(s)
 }
 std::fs::write(store,serde_json::to_vec(&known).unwrap()).map_err(|e|e.to_string())?;
 Ok(selected)
}
#[tauri::command]
async fn flow_pick(window:tauri::Window,app:tauri::AppHandle,multiple:bool)->Result<Vec<String>,String>{
 let dialog=rfd::AsyncFileDialog::new().set_parent(&window).add_filter("Audio",AUDIO);
 let files=if multiple{dialog.pick_files().await.unwrap_or_default()}else{dialog.pick_file().await.into_iter().collect()};
 remember(&app,files.iter().map(|f|f.path().to_owned()).collect())
}
#[tauri::command]
async fn flow_read(app:tauri::AppHandle,path:String)->Result<Response,String>{
 let store=app.path().app_local_data_dir().map_err(|e|e.to_string())?.join("sources.json");
 let known:Vec<String>=serde_json::from_slice(&std::fs::read(store).unwrap_or_default()).unwrap_or_default();
 if !known.contains(&path)||!allowed(Path::new(&path)){return Err("File unavailable".into())}
 tauri::async_runtime::spawn_blocking(move||{
  use sha2::{Digest,Sha256};
  use std::io::Read;
  let mut file=std::fs::File::open(path).map_err(|e|e.to_string())?;
  let size=file.metadata().map_err(|e|e.to_string())?.len();
  if size>536870912{return Err(String::from("File too large"))}
  let mut bytes=Vec::with_capacity(size as usize+32);
  bytes.resize(32,0);
  file.read_to_end(&mut bytes).map_err(|e|e.to_string())?;
  let digest=Sha256::digest(&bytes[32..]);
  bytes[..32].copy_from_slice(&digest);
  Ok(Response::new(bytes))
 }).await.map_err(|e|e.to_string())?
}
#[tauri::command]
fn flow_open()->Vec<String>{std::mem::take(&mut *OPEN.lock().unwrap())}
#[tauri::command]
fn flow_installed()->bool{std::env::current_exe().is_ok_and(|p|p.with_file_name("flow.installed").is_file())}
#[tauri::command]
fn flow_notify(message:String){let _=notify_rust::Notification::new().summary("Chord Flow").body(&message).show();}
fn queue(app:&tauri::AppHandle,args:Vec<String>){
 if let Some(path)=args.get(1){
  if let Ok(list)=remember(app,vec![PathBuf::from(path)]){
   OPEN.lock().unwrap().extend(list);
   let _=app.emit("flow-open",());
  }
 }
}
pub fn configure(builder:tauri::Builder<tauri::Wry>)->tauri::Builder<tauri::Wry>{
 let installed=flow_installed();
 builder.on_window_event(move |window,event|{
  if installed && window.label()=="main" {
   if let tauri::WindowEvent::CloseRequested{api,..}=event {
    api.prevent_close();
    if let Some(view)=window.app_handle().get_webview_window("main"){let _=view.eval("window.dispatchEvent(new Event('flow-hide'))");}
    if window.hide().is_err(){let _=window.minimize();}
   }
  }
 }).plugin(tauri_plugin_single_instance::init(|app,args,_|{
  queue(app,args);
  restore(app);
 })).invoke_handler(tauri::generate_handler![flow_infer,flow_pick,flow_read,flow_open,flow_installed,flow_notify,flow_power,flow_save,flow_sleep,flow_display])
}
pub fn init(app:&tauri::AppHandle)->Result<(),Box<dyn std::error::Error>>{
 let dll=std::env::current_exe()?.with_file_name("onnxruntime.dll");
 ort::init_from(dll.to_string_lossy()).commit()?;
 if flow_installed(){
  use tauri::{menu::{Menu,MenuItem},tray::{TrayIconBuilder,TrayIconEvent,MouseButton,MouseButtonState}};
  let show=MenuItem::with_id(app,"show","פתיחת Chord Flow",true,None::<&str>)?;
  let quit=MenuItem::with_id(app,"quit","יציאה וסיום העיבוד",true,None::<&str>)?;
  let menu=Menu::with_items(app,&[&show,&quit])?;
  let icon=app.default_window_icon().ok_or("Missing tray icon")?.clone();
  TrayIconBuilder::new().icon(icon).tooltip("Chord Flow").menu(&menu)
   .show_menu_on_left_click(false)
   .on_menu_event(|app,event|match event.id.as_ref(){
     "quit"=>app.exit(0),"show"=>restore(app),_=>()
   })
   .on_tray_icon_event(|tray,event|{
    if let TrayIconEvent::Click{button:MouseButton::Left,button_state:MouseButtonState::Up,..}=event{restore(tray.app_handle())}
   }).build(app)?;

 }
 queue(app,std::env::args().collect());
 Ok(())
}

#[tauri::command]
async fn flow_save(window:tauri::Window,name:String,text:String)->Result<bool,String>{
 let Some(file)=rfd::AsyncFileDialog::new().set_parent(&window).set_file_name(name).save_file().await else{return Ok(false)};
 file.write(text.as_bytes()).await.map_err(|e|e.to_string())?;
 Ok(true)
}

// SetThreadExecutionState is thread-local. Keep the requesting thread alive
// until completion, cancellation, or process exit. Never keep the display on.
static POWER:Mutex<Option<std::sync::mpsc::Sender<()>>>=Mutex::new(None);
#[tauri::command]
fn flow_sleep(active:bool){
 let mut sender=POWER.lock().unwrap();
 if !active{sender.take();return}
 if sender.is_some(){return}
 let (tx,rx)=std::sync::mpsc::channel();
 *sender=Some(tx);
 std::thread::spawn(move||{
  #[link(name="kernel32")]
  unsafe extern "system"{fn SetThreadExecutionState(flags:u32)->u32;}
  unsafe{SetThreadExecutionState(0x80000001);}
  let _=rx.recv();
  unsafe{SetThreadExecutionState(0x80000000);}
 });
}

static DISPLAY_LOCK:Mutex<Option<std::sync::mpsc::Sender<()>>>=Mutex::new(None);
#[tauri::command]
fn flow_display(active:bool){
 let mut sender=DISPLAY_LOCK.lock().unwrap();
 if !active{sender.take();return}
 if sender.is_some(){return}
 let (tx,rx)=std::sync::mpsc::channel();
 *sender=Some(tx);
 std::thread::spawn(move||{
  #[link(name="kernel32")]
  unsafe extern "system"{fn SetThreadExecutionState(flags:u32)->u32;}
  unsafe{SetThreadExecutionState(0x80000003);}
  let _=rx.recv();
  unsafe{SetThreadExecutionState(0x80000000);}
 });
}

#[tauri::command]
fn flow_power()->bool{
 #[repr(C)]
 #[derive(Default)]
 struct PowerStatus{ac:u8,flags:u8,percent:u8,saver:u8,life:u32,full:u32}
 #[link(name="kernel32")]
 unsafe extern "system"{fn GetSystemPowerStatus(status:*mut PowerStatus)->i32;}
 let mut s=PowerStatus::default();
 unsafe{GetSystemPowerStatus(&mut s)!=0 && s.ac==1}
}


fn restore(app:&tauri::AppHandle){
 if let Some(w)=app.get_webview_window("main"){let _=w.show();let _=w.unminimize();let _=w.set_focus();}
}
