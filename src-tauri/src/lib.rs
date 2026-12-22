#[cfg(windows)] mod desktop;
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let builder=tauri::Builder::default();
  #[cfg(windows)] let builder=desktop::configure(builder);
  builder
    .setup(|app| {
      #[cfg(windows)] desktop::init(app.handle())?;
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      Ok(())
    })
    .run(tauri::generate_context!())
    .expect("error while building tauri application");
}
