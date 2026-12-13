import {qrcodegen} from "./vendor/qrcodegen";
export const formats={square:[1080,1080],landscape:[1200,628],portrait:[1080,1350]} as const;
export type Artwork={format:keyof typeof formats;template:"service"|"advice"|"review";title:string;subtitle:string;cta:string;accent:string;reviewUrl:string};
export const defaultArtwork:Artwork={format:"square",template:"service",title:"Diagnostyka samochodowa",subtitle:"Zadbaj o sprawność swojego samochodu.",cta:"Umów wizytę w warsztacie",accent:"#e0ad31",reviewUrl:""};
export function reviewCode(url:string){
 const u=new URL(url);
 if(u.protocol!=="https:"||u.username||u.password||u.port||!((u.hostname==="g.page"&&u.pathname.endsWith("/review"))||(u.hostname==="search.google.com"&&u.pathname==="/local/writereview"&&u.searchParams.get("placeid"))))throw Error("Wybierz prawidłowy link do opinii w Local Business.");
 return qrcodegen.QrCode.encodeText(u.href,qrcodegen.QrCode.Ecc.MEDIUM);
}
function cover(ctx:CanvasRenderingContext2D,img:HTMLImageElement,w:number,h:number){
 const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight),iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
 ctx.drawImage(img,(w-iw)/2,(h-ih)/2,iw,ih);
}
function lines(ctx:CanvasRenderingContext2D,text:string,width:number){
 const out:string[]=[];let line="";
 for(const word of text.trim().split(/\s+/).filter(Boolean)){
  if(ctx.measureText(word).width>width){
   if(line){out.push(line);line="";}
   for(const letter of Array.from(word)){if(line&&ctx.measureText(line+letter).width>width){out.push(line);line="";}line+=letter;}
   continue;
  }
  const next=line?line+" "+word:word;if(line&&ctx.measureText(next).width>width){out.push(line);line=word;}else line=next;
 }
 if(line)out.push(line);return out;
}
function textBox(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,width:number,height:number,max:number,min:number,weight:number,color:string){
 if(!text.trim())return;
 for(let size=max;size>=min;size-=2){
  ctx.font=weight+" "+size+"px Arial, sans-serif";const rows=lines(ctx,text,width),step=size*1.24;
  if(rows.length*step<=height){ctx.fillStyle=color;ctx.textBaseline="top";rows.forEach((s,i)=>ctx.fillText(s,x,y+i*step));return;}
 }
 throw Error("Tekst nie mieści się w szablonie. Skróć go lub zmień format.");
}
export function renderArtwork(canvas:HTMLCanvasElement,a:Artwork,logo:HTMLImageElement|null,photo:HTMLImageElement|null){
 const [w,h]=formats[a.format];canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Przeglądarka nie obsługuje Canvas.");
 const accent=/^#[0-9a-f]{6}$/i.test(a.accent)?a.accent:"#e0ad31",p=Math.round(Math.min(w,h)*.07),wide=a.format==="landscape";
 ctx.fillStyle="#101211";ctx.fillRect(0,0,w,h);
 if(photo){cover(ctx,photo,w,h);ctx.fillStyle="rgba(5,7,7,.78)";ctx.fillRect(0,0,w,h);}
 else{const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,"#151817");bg.addColorStop(1,"#303330");ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);}
 ctx.fillStyle=accent;ctx.fillRect(0,0,w,Math.max(8,h*.012));ctx.fillRect(p,h-p-5,w-p*2,5);
 const logoH=wide?58:86,logoW=logo?Math.min(w*.35,logoH*logo.naturalWidth/logo.naturalHeight):0;
 if(logo&&logoW>0)ctx.drawImage(logo,p,p,logoW,logoW*logo.naturalHeight/logo.naturalWidth);
 else textBox(ctx,"AUTO SERWIS GL@BCIO",p,p,w-2*p,logoH,38,20,700,"#fff");
 const footerH=wide?38:55;
 textBox(ctx,"OSTRÓW WIELKOPOLSKI  •  autoserwisglabcio.pl",p,h-p-footerH-14,w-2*p,footerH,wide?26:34,16,600,"#ffffff");
 const top=p+logoH+24,bottom=h-p-footerH-28,available=bottom-top;
 if(a.template==="review"){
  const qr=reviewCode(a.reviewUrl),modules=qr.size+8;
  const room=wide?Math.min(available-8,w*.36):Math.min(w-2*p,available*.51);
  const cell=Math.floor(room/modules);if(cell<4)throw Error("Kod QR jest zbyt gęsty dla tego formatu.");
  const side=cell*modules,x=wide?w-p-side:Math.round((w-side)/2),y=wide?top:Math.round(top+available*.36);
  ctx.fillStyle="#fff";ctx.fillRect(x,y,side,side);ctx.fillStyle="#000";
  for(let row=0;row<qr.size;row++)for(let col=0;col<qr.size;col++)if(qr.getModule(col,row))ctx.fillRect(x+(col+4)*cell,y+(row+4)*cell,cell,cell);
  if(wide){const tw=x-p-32;textBox(ctx,a.title,p,top,tw,available*.32,48,20,700,"#fff");textBox(ctx,a.subtitle,p,top+available*.35,tw,available*.32,30,18,400,"#fff");textBox(ctx,a.cta,p,top+available*.72,tw,available*.26,28,16,700,accent);}
  else{textBox(ctx,a.title,p,top,w-2*p,available*.19,60,24,700,"#fff");textBox(ctx,a.subtitle,p,top+available*.2,w-2*p,available*.15,35,18,400,"#fff");textBox(ctx,a.cta,p,y+side+10,w-2*p,bottom-y-side-10,32,16,700,accent);}
 }else{
  const tag=a.template==="advice"?"PORADNIK KIEROWCY":"SERWIS SAMOCHODOWY";
  textBox(ctx,tag,p,top,w-2*p,available*.13,wide?24:32,16,700,accent);
  textBox(ctx,a.title,p,top+available*.16,w-2*p,available*.37,wide?64:88,26,700,"#fff");
  textBox(ctx,a.subtitle,p,top+available*.55,w-2*p,available*.24,wide?32:44,20,400,"#fff");
  textBox(ctx,a.cta,p,top+available*.82,w-2*p,available*.17,wide?30:42,18,700,accent);
 }
}
