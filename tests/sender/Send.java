package org.openmusictools.flowtest;
import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import java.util.ArrayList;

// Installed only on the disposable emulator. Share two test MediaStore URIs.
public class Send extends Activity {
  @Override public void onCreate(Bundle state){
    super.onCreate(state);
    ArrayList<Uri> files=new ArrayList<>();
    files.add(Uri.parse(getIntent().getStringExtra("first")));
    files.add(Uri.parse(getIntent().getStringExtra("second")));
    Intent i=new Intent(Intent.ACTION_SEND_MULTIPLE);
    i.setType("audio/wav");
    i.putParcelableArrayListExtra(Intent.EXTRA_STREAM,files);
    i.setPackage("org.openmusictools.chordflow.native03");
    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
    startActivity(i);
    finish();
  }
}
