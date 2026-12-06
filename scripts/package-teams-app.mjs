import { crc32 } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const appDir = join(root, "teams-app");
const placeholder = "00000000-0000-0000-0000-000000000000";
const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function appIdFromArgs(argv) {
  const flag = argv.indexOf("--app-id");
  if (flag !== -1) {
    const value = argv[flag + 1];
    if (!value || value.startsWith("--")) {
      throw new Error("Pass a GUID after --app-id.");
    }
    return value;
  }
  const fromEnv = process.env.TEAMS_BOT_APP_ID;
  if (!fromEnv) {
    throw new Error(
      "Set TEAMS_BOT_APP_ID or pass --app-id. The client secret is not read.",
    );
  }
  return fromEnv.trim();
}

function dosDate(date) {
  const time =
    (date.getHours() << 11) |
    (date.getMinutes() << 5) |
    (date.getSeconds() >> 1);
  const day =
    ((date.getFullYear() - 1980) << 9) |
    ((date.getMonth() + 1) << 5) |
    date.getDate();
  return { time, day };
}

function u16(value) {
  const buffer = Buffer.alloc(2);
  buffer.writeUInt16LE(value);
  return buffer;
}

function u32(value) {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32LE(value >>> 0);
  return buffer;
}

function zipStore(files) {
  const now = dosDate(new Date());
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const data = file.data;
    const checksum = crc32(data);
    const local = Buffer.concat([
      u32(0x04034b50),
      u16(20),
      u16(0),
      u16(0),
      u16(now.time),
      u16(now.day),
      u32(checksum),
      u32(data.length),
      u32(data.length),
      u16(name.length),
      u16(0),
      name,
      data,
    ]);
    const central = Buffer.concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0),
      u16(0),
      u16(now.time),
      u16(now.day),
      u32(checksum),
      u32(data.length),
      u32(data.length),
      u16(name.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      name,
    ]);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const centralDirectory = Buffer.concat(centrals);
  const end = Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(files.length),
    u16(files.length),
    u32(centralDirectory.length),
    u32(offset),
    u16(0),
  ]);
  return Buffer.concat([...locals, centralDirectory, end]);
}

const appId = appIdFromArgs(process.argv.slice(2));
if (!guid.test(appId) || appId === placeholder) {
  throw new Error("TEAMS_BOT_APP_ID must be a non-placeholder GUID.");
}

const manifest = readFileSync(join(appDir, "manifest.json"), "utf8").replaceAll(
  placeholder,
  appId,
);
if (manifest.includes(placeholder)) {
  throw new Error("Manifest is missing the app id placeholder.");
}

const zip = zipStore([
  { name: "manifest.json", data: Buffer.from(manifest) },
  { name: "color.png", data: readFileSync(join(appDir, "color.png")) },
  { name: "outline.png", data: readFileSync(join(appDir, "outline.png")) },
]);

const outDir = join(appDir, "dist");
mkdirSync(outDir, { recursive: true });
const outPath = join(outDir, "bubblegum-chatbot.zip");
writeFileSync(outPath, zip);
console.log(outPath);
