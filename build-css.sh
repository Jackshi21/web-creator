#!/bin/bash
cd "$(dirname "$0")"
node -e "
const tailwindcss = require('tailwindcss');
const fs = require('fs');
const postcss = require('postcss');
const html = fs.readFileSync('./claude-ide.html', 'utf8');

// 提取所有 class 属性
const classes = new Set();
html.match(/class=\"([^\"]+)\"/g)?.forEach(match => {
  const classList = match.match(/class=\"([^\"]+)\"/)[1];
  classList.split(/\s+/).forEach(c => classes.add(c));
});

// 使用 JIT 模式
const result = postcss([
  tailwindcss({
    content: [{ raw: html }],
  })
]).process('@tailwind base; @tailwind components; @tailwind utilities;', {
  from: undefined,
}).then(result => {
  fs.writeFileSync('./public/output.css', result.css);
  console.log('CSS built successfully with', classes.size, 'unique classes');
});
"
