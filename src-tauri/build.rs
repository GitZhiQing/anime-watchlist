fn main() {
    // 重绘图标（npm run icons）后强制重跑构建脚本，重新嵌入 Windows exe 图标资源
    println!("cargo:rerun-if-changed=icons");
    tauri_build::build()
}
