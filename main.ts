import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { crc32 } from "node:zlib";

const SCALE = 2;
const W = 1024 * SCALE, H = 1024 * SCALE;
const OUT = "/output/entry.png";

type FB = Uint8Array;
function makeFB(w:number,h:number){ return new Uint8Array(w*h*4); }
function setPix(fb:FB,w:number,x:number,y:number,r:number,g:number,b:number,a:number){
  if(x<0||y<0||x>=w||y>=H) return;
  const i=(y*w+x)*4;
  // alpha blend over existing
  const da=fb[i+3]/255;
  const sa=a/255;
  const oa=sa+da*(1-sa);
  if(oa===0) return;
  fb[i]=Math.round((r*sa + fb[i]*da*(1-sa))/oa);
  fb[i+1]=Math.round((g*sa + fb[i+1]*da*(1-sa))/oa);
  fb[i+2]=Math.round((b*sa + fb[i+2]*da*(1-sa))/oa);
  fb[i+3]=Math.round(oa*255);
}

function fillEllipse(fb:FB,w:number,h:number,cx:number,cy:number,rx:number,ry:number,r:number,g:number,b:number,a:number){
  for(let y=cy-ry;y<=cy+ry;y++){
    for(let x=cx-rx;x<=cx+rx;x++){
      const dx=(x-cx)/rx, dy=(y-cy)/ry;
      if(dx*dx+dy*dy<=1) setPix(fb,w,x,y,r,g,b,a);
    }
  }
}
function fillPoly(fb:FB,w:number,h:number,pts:[number,number][],r:number,g:number,b:number,a:number){
  // scanline
  let minY=H,maxY=0;
  for(const p of pts){ minY=Math.min(minY,p[1]); maxY=Math.max(maxY,p[1]); }
  minY=Math.max(0,Math.floor(minY)); maxY=Math.min(h-1,Math.ceil(maxY));
  for(let y=minY;y<=maxY;y++){
    const xs:number[]=[];
    for(let i=0;i<pts.length;i++){
      const [x1,y1]=pts[i]; const [x2,y2]=pts[(i+1)%pts.length];
      if((y1<=y && y2>y)||(y2<=y && y1>y)){
        const t=(y-y1)/(y2-y1);
        xs.push(x1+t*(x2-x1));
      }
    }
    xs.sort((a,b)=>a-b);
    for(let i=0;i+1<xs.length;i+=2){
      for(let x=Math.ceil(xs[i]);x<=Math.floor(xs[i+1]);x++) setPix(fb,w,x,y,r,g,b,a);
    }
  }
}
function thickLine(fb:FB,w:number,h:number,x0:number,y0:number,x1:number,y1:number,thick:number,r:number,g:number,b:number,a:number){
  const dx=x1-x0, dy=y1-y0;
  const len=Math.hypot(dx,dy);
  const steps=Math.ceil(len);
  const half=thick/2;
  for(let i=0;i<=steps;i++){
    const t=i/steps;
    const x=x0+dx*t, y=y0+dy*t;
    fillEllipse(fb,w,h,Math.round(x),Math.round(y),Math.round(half),Math.round(half),r,g,b,a);
  }
}

function main(){
  mkdirSync("/output",{recursive:true});
  const fb=makeFB(W,H);
  // background mint
  for(let i=0;i<W*H;i++){ fb[i*4]=150; fb[i*4+1]=225; fb[i*4+2]=185; fb[i*4+3]=255; }
  // floor
  for(let y=Math.floor(H*0.62);y<H;y++) for(let x=0;x<W;x++){ const i=(y*W+x)*4; fb[i]=195;fb[i+1]=120;fb[i+2]=80; }

  // window
  const cx=W/2, cy=H*0.30, rw=W*0.30, rh=H*0.26;
  // sky arch
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    const dx=(x-cx)/rw, dy=(y-cy)/rw;
    if(y>=cy && y<=cy+rh && x>=cx-rw && x<=cx+rw){
      // inside
    } else if(y<cy && dx*dx+dy*dy<=1){ }
    else continue;
    const i=(y*W+x)*4; fb[i]=190;fb[i+1]=225;fb[i+2]=245;
  }
  // sun
  fillEllipse(fb,W,H,cx,cy,40*SCALE,40*SCALE,255,230,120,255);
  // frame
  thickLine(fb,W,H,cx-rw,cy-rw,cx+rw,cy-rw,8*SCALE,90,70,50,255);
  // verticals
  thickLine(fb,W,H,cx-rw,cy,cx-rw,cy+rh,6*SCALE,90,70,50,255);
  thickLine(fb,W,H,cx+rw,cy,cx+rw,cy+rh,6*SCALE,90,70,50,255);
  thickLine(fb,W,H,cx,cy,cx,cy+rh,4*SCALE,90,70,50,255);
  thickLine(fb,W,H,cx-rw,cy+rh,cx+rw,cy+rh,6*SCALE,90,70,50,255);

  // shadows
  fillEllipse(fb,W,H,W*0.26,H*0.89,W*0.16*W?0:0,0,0,0,0); // placeholder no
  // proper soft shadows as ellipses dark
  fillEllipse(fb,W,H,Math.round(W*0.26),Math.round(H*0.89),Math.round(0.16*W),Math.round(0.03*H),30,20,15,120);
  fillEllipse(fb,W,H,Math.round(W*0.81),Math.round(H*0.81),Math.round(0.15*W),Math.round(0.03*H),30,20,15,120);

  // pawprints
  for(let i=0;i<9;i++){
    const px=Math.round(W*(0.74-i*0.05));
    const py=Math.round(H*(0.76+(i%2)*0.008));
    fillEllipse(fb,W,H,px,py,12*SCALE,8*SCALE,60,40,25,255);
  }

  // cat
  const cat_cx=Math.round(W*0.24), cat_base=Math.round(H*0.86);
  fillEllipse(fb,W,H,cat_cx,cat_base-150*SCALE,170*SCALE,150*SCALE,20,20,22,255);
  fillEllipse(fb,W,H,cat_cx,cat_base-165*SCALE,100*SCALE,95*SCALE,245,245,240,255);
  const head_cx=cat_cx, head_cy=cat_base-340*SCALE;
  fillEllipse(fb,W,H,head_cx,head_cy,135*SCALE,120*SCALE,20,20,22,255);
  fillEllipse(fb,W,H,head_cx,head_cy+50*SCALE,80*SCALE,70*SCALE,245,245,240,255);
  // ears
  fillPoly(fb,W,H,[[head_cx-120*SCALE,head_cy-100*SCALE],[head_cx-70*SCALE,head_cy-220*SCALE],[head_cx-25*SCALE,head_cy-100*SCALE]],20,20,22,255);
  fillPoly(fb,W,H,[[head_cx+120*SCALE,head_cy-100*SCALE],[head_cx+70*SCALE,head_cy-220*SCALE],[head_cx+25*SCALE,head_cy-100*SCALE]],20,20,22,255);
  fillPoly(fb,W,H,[[head_cx-105*SCALE,head_cy-105*SCALE],[head_cx-72*SCALE,head_cy-185*SCALE],[head_cx-40*SCALE,head_cy-105*SCALE]],230,150,150,255);
  fillPoly(fb,W,H,[[head_cx+105*SCALE,head_cy-105*SCALE],[head_cx+72*SCALE,head_cy-185*SCALE],[head_cx+40*SCALE,head_cy-105*SCALE]],230,150,150,255);
  // eyes
  const eye_y=head_cy-5*SCALE;
  for(const ex of [head_cx-50*SCALE, head_cx+50*SCALE]){
    fillEllipse(fb,W,H,ex,eye_y,30*SCALE,12*SCALE,250,250,240,255);
    fillEllipse(fb,W,H,ex,eye_y+6*SCALE,30*SCALE,8*SCALE,20,20,22,255);
  }
  // nose
  fillPoly(fb,W,H,[[head_cx-9*SCALE,head_cy+35*SCALE],[head_cx+9*SCALE,head_cy+35*SCALE],[head_cx,head_cy+48*SCALE]],230,120,130,255);
  // whiskers
  for(const side of [-1,1]){
    for(let i=0;i<3;i++){
      const y=head_cy+(i-1)*14*SCALE+25*SCALE;
      thickLine(fb,W,H,head_cx+side*12*SCALE,y,head_cx+side*160*SCALE,y+side*(i-1)*6*SCALE,2*SCALE,210,210,210,255);
    }
  }
  // leaf crown
  fillEllipse(fb,W,H,head_cx,head_cy-130*SCALE,34*SCALE,20*SCALE,60,170,80,255);
  thickLine(fb,W,H,head_cx,head_cy-150*SCALE,head_cx,head_cy-110*SCALE,2*SCALE,40,120,60,255);
  // soil smudge paw
  const lp_x=cat_cx-70*SCALE, lp_y=cat_base-50*SCALE;
  fillEllipse(fb,W,H,lp_x,lp_y,34*SCALE,24*SCALE,245,245,240,255);
  fillEllipse(fb,W,H,lp_x-3*SCALE,lp_y,18*SCALE,12*SCALE,60,40,25,255);

  // pot
  const rim_cx=Math.round(W*0.70), rim_cy=Math.round(H*0.68);
  const rim_h=90*SCALE, rim_w=30*SCALE;
  const bx=Math.round(W*0.95), byt=rim_cy-50*SCALE, byb=rim_cy+50*SCALE;
  fillPoly(fb,W,H,[[rim_cx,rim_cy-rim_h],[bx,byt],[bx,byb],[rim_cx,rim_cy+rim_h]],200,110,70,255);
  // ridges
  for(const t of [0.33,0.66]){
    const x=rim_cx+Math.round((bx-rim_cx)*t);
    const half=Math.round(rim_h*(1-t)+50*SCALE*t);
    thickLine(fb,W,H,x,rim_cy-half,x,rim_cy+half,3*SCALE,160,80,50,255);
  }
  fillEllipse(fb,W,H,rim_cx,rim_cy,rim_w+10*SCALE,rim_h+12*SCALE,170,85,55,255);
  fillEllipse(fb,W,H,rim_cx,rim_cy,rim_w,rim_h-8*SCALE,45,30,20,255);
  fillEllipse(fb,W,H,bx,rim_cy,18*SCALE,50*SCALE,170,85,55,255);
  fillEllipse(fb,W,H,bx,rim_cy,12*SCALE,44*SCALE,150,75,45,255);

  // paw on rim
  const paw_x=rim_cx-18*SCALE, paw_y=rim_cy-rim_h+18*SCALE;
  fillEllipse(fb,W,H,paw_x,paw_y,34*SCALE,24*SCALE,245,245,240,255);

  // soil heap + clumps
  fillEllipse(fb,W,H,rim_cx,rim_cy,80*SCALE,60*SCALE,55,35,22,255);
  for(let i=0;i<14;i++){
    const sx=rim_cx-(i+1)*22*SCALE+(i%3)*10*SCALE;
    const sy=rim_cy+(i%5-2)*16*SCALE;
    const r=(5+i%4)*SCALE;
    fillEllipse(fb,W,H,sx,sy,r,r,55,35,22,255);
  }

  // saucer
  const scx=Math.round(W*0.90), scy=Math.round(H*0.86);
  fillEllipse(fb,W,H,scx,scy,55*SCALE,16*SCALE,200,110,70,255);
  fillEllipse(fb,W,H,scx,scy,40*SCALE,9*SCALE,130,65,45,255);

  // plant leaves
  const stems:[[number,number,number,number]] = [
    [rim_cx+10*SCALE,rim_cy,Math.round(W*0.78),Math.round(H*0.74)],
    [rim_cx+5*SCALE,rim_cy,Math.round(W*0.72),Math.round(H*0.80)],
    [rim_cx,rim_cy,Math.round(W*0.82),Math.round(H*0.70)],
    [rim_cx+15*SCALE,rim_cy,Math.round(W*0.76),Math.round(H*0.66)],
  ];
  for(const [sx,sy,ex,ey] of stems){
    thickLine(fb,W,H,sx,sy,ex,ey,4*SCALE,60,120,50,255);
    const mx=(sx+ex)/2, my=(sy+ey)/2;
    fillEllipse(fb,W,H,Math.round(mx),Math.round(my),45*SCALE,18*SCALE,70,160,70,255);
    thickLine(fb,W,H,Math.round(mx-35*SCALE),Math.round(my),Math.round(mx+35*SCALE),Math.round(my),2*SCALE,45,110,45,255);
  }

  // fur strokes on cat body
  for(let i=0;i<30;i++){
    const x=cat_cx+(i%7-3)*20*SCALE+(Math.floor(i/7))*14*SCALE-70*SCALE;
    const y=cat_base-300*SCALE+Math.floor(i/7)*35*SCALE;
    thickLine(fb,W,H,x,y,x+14*SCALE,y+7*SCALE,1*SCALE,60,60,62,180);
  }
  // rim light overlay on cat
  fillEllipse(fb,W,H,head_cx+120*SCALE,head_cy,20*SCALE,90*SCALE,255,255,220,60);

  // downscale 2x (box filter)
  const outW=1024,outH=1024;
  const out=new Uint8Array(outW*outH*4);
  for(let y=0;y<outH;y++) for(let x=0;x<outW;x++){
    let r=0,g=0,b=0,a=0;
    for(let dy=0;dy<SCALE;dy++) for(let dx=0;dx<SCALE;dx++){
      const i=((y*SCALE+dy)*W+(x*SCALE+dx))*4;
      r+=fb[i]; g+=fb[i+1]; b+=fb[i+2]; a+=fb[i+3];
    }
    const n=SCALE*SCALE;
    const j=(y*outW+x)*4;
    out[j]=Math.round(r/n); out[j+1]=Math.round(g/n); out[j+2]=Math.round(b/n); out[j+3]=Math.round(a/n);
  }

  // PNG encode
  // build raw image data with filter byte 0 per row
  const raw=new Uint8Array(outH*(1+outW*4));
  for(let y=0;y<outH;y++){
    raw[y*(1+outW*4)]=0;
    for(let x=0;x<outW;x++){
      const s=(y*outW+x)*4, d=y*(1+outW*4)+1+x*4;
      raw[d]=out[s]; raw[d+1]=out[s+1]; raw[d+2]=out[s+2]; raw[d+3]=out[s+3];
    }
  }
  const idat=deflateSync(raw);
  function chunk(type:string,data:Uint8Array){
    const len=data.length;
    const buf=new Uint8Array(12+len);
    const dv=new DataView(buf.buffer);
    dv.setUint32(0,len);
    for(let i=0;i<4;i++) buf[4+i]=type.charCodeAt(i);
    buf.set(data,8);
    // crc over type+data
    const crcBuf=new Uint8Array(4+data.length);
    for(let i=0;i<4;i++) crcBuf[i]=type.charCodeAt(i);
    crcBuf.set(data,4);
    dv.setUint32(8+len, crc32(crcBuf));
    return buf;
  }
  const ihdr=new Uint8Array(13);
  const dv=new DataView(ihdr.buffer);
  dv.setUint32(0,outW); dv.setUint32(4,outH);
  ihdr[8]=8; ihdr[9]=6; ihdr[10]=0; ihdr[11]=0; ihdr[12]=0;
  const signature=new Uint8Array([137,80,78,71,13,10,26,10]);
  const ihdrChunk=chunk("IHDR",ihdr);
  const idatChunk=chunk("IDAT",idat);
  const iendChunk=chunk("IEND",new Uint8Array(0));
  const total=signature.length+ihdrChunk.length+idatChunk.length+iendChunk.length;
  const file=new Uint8Array(total);
  let off=0;
  file.set(signature,off); off+=signature.length;
  file.set(ihdrChunk,off); off+=ihdrChunk.length;
  file.set(idatChunk,off); off+=idatChunk.length;
  file.set(iendChunk,off);
  writeFileSync(OUT,file);
  console.log("saved",OUT,outW,outH);
}

main();
