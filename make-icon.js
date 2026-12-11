const fs = require('fs');
const zlib = require('zlib');

function crc32(buf) {
  let c = ~0 >>> 0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1));
  }
  return (~c) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function makePng(size) {
  const w = size, h = size;
  const raw = Buffer.alloc((w + 1) * h);
  const px = (x,y) => {
    const u = x / (w-1), v = y / (h-1);
    // rounded rect mask
    const r = w*0.22;
    const dx = Math.max(Math.abs(x - w/2) - (w/2 - r), 0);
    const dy = Math.max(Math.abs(y - h/2) - (h/2 - r), 0);
    const dist = Math.sqrt(dx*dx + dy*dy) - r;
    if (dist > 1.2) return [0,0,0,0];
    const edge = Math.max(0, Math.min(1, 1.2 - dist));
    // nord gradient background
    const t = (u+v)/2;
    let R = 46 + (59-46)*t;
    let G = 52 + (66-52)*t;
    let B = 64 + (82-64)*t;
    // subtle frost glow
    const gx = (x-w*0.3)/(w*0.7), gy = (y-h*0.25)/(h*0.7);
    const g = Math.exp(-(gx*gx+gy*gy)*2.2) * 0.35;
    R += (136- R)*g; G += (192-G)*g; B += (208-B)*g;
    // notepad shape
    const nx1=w*0.26, nx2=w*0.74, ny1=h*0.24, ny2=h*0.78;
    const inNote = x>=nx1 && x<=nx2 && y>=ny1 && y<=ny2;
    const nr = w*0.04;
    const ndx = Math.max(Math.abs(x-(nx1+nx2)/2)-((nx2-nx1)/2-nr),0);
    const ndy = Math.max(Math.abs(y-(ny1+ny2)/2)-((ny2-ny1)/2-nr),0);
    const nd = Math.sqrt(ndx*ndx+ndy*ndy)-nr;
    if (nd <= 1.0) {
      const ne = Math.max(0, Math.min(1, 1.0-nd));
      // paper
      const pr=236, pg=239, pb=244;
      // folded corner
      const fold = (x-nx1) + (y-ny1);
      const foldLimit = w*0.16;
      if (fold < foldLimit) {
        const fr=216, fg=222, fb=233;
        const fe = Math.max(0, Math.min(1,(foldLimit-fold)/2));
        R = R*(1-ne) + (fr*fe + pr*(1-fe))*ne;
        G = G*(1-ne) + (fg*fe + pg*(1-fe))*ne;
        B = B*(1-ne) + (fb*fe + pb*(1-fe))*ne;
      } else {
        R = R*(1-ne) + pr*ne; G = G*(1-ne) + pg*ne; B = B*(1-ne) + pb*ne;
      }
      // lines
      const lineYs = [0.42,0.52,0.62,0.72].map(p=>h*p);
      for (const ly of lineYs) {
        const ld = Math.abs(y-ly);
        if (ld < w*0.012 && x> w*0.36 && x < w*0.67) {
          const le = 1 - ld/(w*0.012);
          R = R*(1-le*0.35) + 216*le*0.35;
          G = G*(1-le*0.35) + 222*le*0.35;
          B = B*(1-le*0.35) + 233*le*0.35;
        }
      }
      // check circle
      const cx=w*0.43, cy=h*0.56, cr=w*0.075;
      const cd = Math.sqrt((x-cx)*(x-cx)+(y-cy)*(y-cy));
      if (Math.abs(cd-cr) < w*0.014) {
        const ce = 1 - Math.abs(cd-cr)/(w*0.014);
        R = R*(1-ce) + 136*ce; G = G*(1-ce) + 192*ce; B = B*(1-ce) + 208*ce;
      } else if (cd < cr) {
        const fill = Math.max(0, Math.min(1,(cr-cd)/(w*0.01)));
        R = R*(1-fill*0.18) + 136*fill*0.18;
        G = G*(1-fill*0.18) + 192*fill*0.18;
        B = B*(1-fill*0.18) + 208*fill*0.18;
        // check mark
        const p1x=cx-cr*0.45, p1y=cy+cr*0.05;
        const p2x=cx-cr*0.1, p2y=cy+cr*0.4;
        const p3x=cx+cr*0.5, p3y=cy-cr*0.35;
        function dseg(px,py,ax,ay,bx,by){
          const vx=bx-ax,vy=by-ay,wx=px-ax,wy=py-ay;
          let t=(vx*wx+vy*wy)/((vx*vx+vy*vy)||1); t=Math.max(0,Math.min(1,t));
          const dx=px-(ax+vx*t), dy=py-(ay+vy*t); return Math.sqrt(dx*dx+dy*dy);
        }
        const md = Math.min(dseg(x,y,p1x,p1y,p2x,p2y), dseg(x,y,p2x,p2y,p3x,p3y));
        if (md < w*0.018) {
          const me = 1 - md/(w*0.018);
          R = R*(1-me) + 163*me; G = G*(1-me) + 190*me; B = B*(1-me) + 140*me;
        }
      }
      // top binder
      if (y >= ny1 && y <= ny1 + h*0.085 && nd <= 1.0) {
        R = R*0.15 + 94*0.85; G = G*0.15 + 129*0.85; B = B*0.15 + 172*0.85;
      }
      // binder dots
      for (const bx of [0.38,0.5,0.62]) {
        const dd = Math.sqrt((x-w*bx)*(x-w*bx)+(y-(ny1+h*0.042))*(y-(ny1+h*0.042)));
        if (dd < w*0.018) { R=236;G=239;B=244; }
      }
    }
    // pencil accent
    const px1=w*0.67, py1=w*0.66, px2=w*0.82, py2=w*0.51;
    // pencil body as rotated rect distance
    const ang = Math.atan2(py2-py1, px2-px1);
    const lenp = Math.sqrt((px2-px1)**2+(py2-py1)**2);
    const lx = Math.cos(-ang)*(x-px1) - Math.sin(-ang)*(y-py1);
    const ly2 = Math.sin(-ang)*(x-px1) + Math.cos(-ang)*(y-py1);
    if (lx >=0 && lx <= lenp && Math.abs(ly2) < w*0.028) {
      const t2 = lx/lenp;
      let rr,gg,bb;
      if (t2 > 0.82) { rr=235;gg=203;bb=139; } // tip
      else if (t2 > 0.72) { rr=216;gg=222;bb=233; } // ferrule
      else if (t2 < 0.12) { rr=191;gg=97;bb=106; } // eraser
      else { rr=235;gg=203;bb=139; }
      R=R*0.1+rr*0.9; G=G*0.1+gg*0.9; B=B*0.1+bb*0.9;
      if (Math.abs(ly2) > w*0.022) { R*=0.75; G*=0.75; B*=0.75; }
    }
    if (lx > lenp && lx < lenp + w*0.035 && Math.abs(ly2) < w*0.028*(1-(lx-lenp)/(w*0.035))) {
      R=R*0.1+59*0.9; G=G*0.1+66*0.9; B=B*0.1+82*0.9;
    }

    return [Math.round(Math.max(0,Math.min(255,R))), Math.round(Math.max(0,Math.min(255,G))), Math.round(Math.max(0,Math.min(255,B))), Math.round(255*edge)];
  };
  for (let y=0;y<h;y++){
    raw[(w+1)*y]=0; // filter
    for (let x=0;x<w;x++){
      const [r,g,b,a]=px(x,y);
      const i=(w+1)*y+1+x*4;
      raw[i]=r; raw[i+1]=g; raw[i+2]=b; raw[i+3]=a;
    }
  }
  const sig = Buffer.from([137,80,78,71,13,10,26,10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w,0); ihdr.writeUInt32BE(h,4); ihdr[8]=8; ihdr[9]=6; ihdr[10]=0; ihdr[11]=0; ihdr[12]=0;
  const idat = zlib.deflateSync(raw, {level:9});
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}
fs.mkdirSync('build', {recursive:true});
fs.writeFileSync('build/icon.png', makePng(512));
fs.writeFileSync('build/icon-256.png', makePng(256));
// also make ico (png-in-ico)
const png = fs.readFileSync('build/icon-256.png');
const icoHeader = Buffer.alloc(6); icoHeader.writeUInt16LE(0,0); icoHeader.writeUInt16LE(1,2); icoHeader.writeUInt16LE(1,4);
const entry = Buffer.alloc(16);
entry[0]=0; entry[1]=0; // 256
entry[2]=0; entry[3]=0;
entry.writeUInt16LE(1,4); entry.writeUInt16LE(32,6);
entry.writeUInt32LE(png.length,8); entry.writeUInt32LE(22,12);
fs.writeFileSync('build/icon.ico', Buffer.concat([icoHeader, entry, png]));
console.log('icons ok');
