const fs = require('fs');
const path = require('path');

// 确保 out 目录存在
const outDir = path.join(__dirname, 'out');
if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir);
}

// 复制前端文件
const readerJs = fs.readFileSync(path.join(__dirname, 'web', 'reader.js'), 'utf8');
const readerCss = fs.readFileSync(path.join(__dirname, 'web', 'reader.css'), 'utf8');

// 写入到 out 目录
fs.writeFileSync(path.join(outDir, 'reader.js'), readerJs);
fs.writeFileSync(path.join(outDir, 'reader.css'), readerCss);

console.log('前端资源已成功复制到 out 目录');