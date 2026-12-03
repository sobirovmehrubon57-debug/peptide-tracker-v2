import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type);
  const body = Buffer.concat([name, data]);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
}
function insideRoundRect(x, y, left, top, right, bottom, radius) {
  const cx = Math.max(left + radius, Math.min(right - radius, x));
  const cy = Math.max(top + radius, Math.min(bottom - radius, y));
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}
function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function makePng(size) {
  const pixels = Buffer.alloc(size * size * 4);
  const scale = size / 192;
  const lineWidth = Math.max(3, 5 * scale);
  const points = [[.34,.32],[.66,.44],[.34,.56],[.66,.68]].map(([x,y]) => [x*size,y*size]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let color = [15,17,21,255];
    const px=x+.5, py=y+.5;
    const pad=22*scale;
    if (insideRoundRect(px,py,pad,pad,size-pad,size-pad,30*scale)) color=[27,33,43,255];
    const border = insideRoundRect(px,py,pad,pad,size-pad,size-pad,30*scale) &&
      !insideRoundRect(px,py,pad+2*scale,pad+2*scale,size-pad-2*scale,size-pad-2*scale,28*scale);
    if (border) color=[79,156,255,255];
    if (points.slice(0,-1).some((p,i)=>segmentDistance(px,py,...p,...points[i+1])<=lineWidth)) color=[103,184,255,255];
    for (const [cx,cy] of points) {
      const dist=Math.hypot(px-cx,py-cy);
      if (dist<=5.5*scale) color=[15,17,21,255];
      if (dist>5.5*scale && dist<=7.5*scale) color=[103,184,255,255];
    }
    const offset=(y*size+x)*4;
    pixels[offset]=color[0];pixels[offset+1]=color[1];pixels[offset+2]=color[2];pixels[offset+3]=color[3];
  }
  const scanlines=Buffer.alloc((size*4+1)*size);
  for(let y=0;y<size;y++) pixels.copy(scanlines,y*(size*4+1)+1,y*size*4,(y+1)*size*4);
  const ihdr=Buffer.alloc(13);
  ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",ihdr),chunk("IDAT",deflateSync(scanlines)),chunk("IEND",Buffer.alloc(0))]);
}
const output=resolve(process.argv[2]||"_site/icons");
mkdirSync(output,{recursive:true});
for(const [size,name] of [[192,"icon-192.png"],[512,"icon-512.png"],[180,"apple-touch-icon.png"]]){
  writeFileSync(resolve(output,name),makePng(size));
}
console.log("Generated PWA PNG icons: 192, 512 and Apple touch 180.");
