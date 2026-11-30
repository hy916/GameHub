#!/usr/bin/env node
// 把 app.json 里的 version / versionCode / buildNumber 同步为指定值，供 CI 使用。
// 用法：node scripts/set-version.js 4.0.1 101

const fs = require("fs");
const path = require("path");

const [, , version, build] = process.argv;

if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`版本号必须形如 4.0.1，收到：${version || "(空)"}`);
  process.exit(1);
}
if (!build || !/^\d+$/.test(build)) {
  console.error(`构建号必须是整数，收到：${build || "(空)"}`);
  process.exit(1);
}

const file = path.join(__dirname, "..", "app.json");
const json = JSON.parse(fs.readFileSync(file, "utf8"));
if (!json.expo) {
  console.error("app.json 里没有 expo 字段");
  process.exit(1);
}

json.expo.version = version;
json.expo.ios = { ...(json.expo.ios || {}), buildNumber: String(build) };
json.expo.android = { ...(json.expo.android || {}), versionCode: Number(build) };

fs.writeFileSync(file, JSON.stringify(json, null, 2) + "\n");
console.log(
  `app.json → version ${version} / android.versionCode ${build} / ios.buildNumber ${build}`,
);
