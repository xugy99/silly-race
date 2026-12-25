#!/usr/bin/env python3
"""Draws the invented adverts of the night circuits: barrier boards, shop fascias, blade signs and video walls.

NightAds.png   4096x2048: 2 columns x 8 rows, each 8:1.
NightSigns.png 4096x4096: 32 fascias (4x8, 8:1), 16 blades (1:4), 16 screens (4x4, 2:1).
"""
import subprocess,tempfile
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'GeneratedInput/night'
ADS=(2,8)                      # columns, rows
SHEET=4096
def ad_cell(n):
    """u0,v0,u1,v1 of barrier advert n."""
    c,r=n%2,(n//2)%8;return c/2,r/8,(c+1)/2,(r+1)/8
def fascia_cell(n):
    n%=32;c,r=n%4,n//4;return c/4,r/32,(c+1)/4,(r+1)/32
def blade_cell(n):
    n%=16;return n/16,.25,(n+1)/16,.5
def screen_cell(n):
    n%=16;c,r=n%4,n//4;return c/4,.5+r/8,(c+1)/4,.5+(r+1)/8

SWIFT=r'''
import AppKit
func canvas(_ w:Int,_ h:Int)->NSBitmapImageRep{let r=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:w,pixelsHigh:h,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!;NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:r);NSGraphicsContext.current!.imageInterpolation = .high;return r}
func rgb(_ h:Int,_ a:CGFloat=1)->NSColor{NSColor(deviceRed:CGFloat(h>>16&255)/255,green:CGFloat(h>>8&255)/255,blue:CGFloat(h&255)/255,alpha:a)}
func fill(_ r:NSRect,_ c:Int,_ a:CGFloat=1){rgb(c,a).setFill();NSBezierPath(rect:r).fill()}
func grad(_ r:NSRect,_ a:Int,_ b:Int,_ angle:CGFloat){NSGradient(starting:rgb(a),ending:rgb(b))!.draw(in:r,angle:angle)}
func font(_ n:String,_ s:CGFloat)->NSFont{NSFont(name:n,size:s) ?? NSFont.systemFont(ofSize:s,weight:.black)}
func text(_ s:String,_ r:NSRect,_ f:String,_ size:CGFloat,_ c:Int,_ kern:CGFloat=4,_ glow:Int?=nil,_ alpha:CGFloat=1){
    var z=size;var a=NSAttributedString();var m=NSSize.zero
    while z>6{var k:[NSAttributedString.Key:Any]=[.font:font(f,z),.foregroundColor:rgb(c,alpha),.kern:kern*z/size]
        if let g=glow{let sh=NSShadow();sh.shadowBlurRadius=z*0.35;sh.shadowColor=rgb(g);k[.shadow]=sh}
        a=NSAttributedString(string:s,attributes:k);m=a.size();if m.width<r.width*0.92{break};z*=0.94}
    a.draw(at:NSPoint(x:r.midX-m.width/2+kern/2,y:r.midY-m.height/2))}
func poly(_ p:[(CGFloat,CGFloat)],_ c:Int,_ a:CGFloat=1){let b=NSBezierPath();b.move(to:NSPoint(x:p[0].0,y:p[0].1));for q in p[1...]{b.line(to:NSPoint(x:q.0,y:q.1))};b.close();rgb(c,a).setFill();b.fill()}
func disc(_ x:CGFloat,_ y:CGFloat,_ r:CGFloat,_ c:Int,_ a:CGFloat=1){rgb(c,a).setFill();NSBezierPath(ovalIn:NSRect(x:x-r,y:y-r,width:2*r,height:2*r)).fill()}
func ring(_ x:CGFloat,_ y:CGFloat,_ r:CGFloat,_ w:CGFloat,_ c:Int,_ a:CGFloat=1){let b=NSBezierPath(ovalIn:NSRect(x:x-r,y:y-r,width:2*r,height:2*r));b.lineWidth=w;rgb(c,a).setStroke();b.stroke()}
func clip(_ r:NSRect,_ f:()->Void){NSGraphicsContext.saveGraphicsState();NSBezierPath(rect:r).addClip();f();NSGraphicsContext.restoreGraphicsState()}
func save(_ r:NSBitmapImageRep,_ n:String){try! r.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:CommandLine.arguments[1]+"/"+n))}
let H="HelveticaNeue-CondensedBlack",F="Futura-CondensedExtraBold",A="AvenirNext-Heavy",AI="AvenirNext-HeavyItalic",D="Didot-Bold",G="GillSans-UltraBold",B="BodoniSvtyTwoITCTT-Bold",S="SnellRoundhand-Black",I="Impact",FM="Futura-Medium",AU="AvenirNext-UltraLight",AD="AvenirNext-DemiBold"

// Barrier boards.
struct Ad{let s:String;let f:String;let bg:Int;let bg2:Int;let fg:Int;let mark:Int;let style:Int}
let ads:[Ad]=[Ad(s:"KORVANE",f:D,bg:0x0c3b2b,bg2:0x0a2e23,fg:0xf0d9a0,mark:0xd9b765,style:0),Ad(s:"VELDRIN TYRES",f:AI,bg:0xf5c400,bg2:0xf0b600,fg:0x101010,mark:0xc81420,style:1),
 Ad(s:"ZEPHYRA AIR",f:A,bg:0xf4f5f7,bg2:0xe4e9ef,fg:0x10316b,mark:0xe0234e,style:2),Ad(s:"TORRENT FUELS",f:F,bg:0x0d4f3c,bg2:0x0b4333,fg:0xf5d547,mark:0xffffff,style:1),
 Ad(s:"OCTANE",f:AI,bg:0xff5a0a,bg2:0xf04400,fg:0xffffff,mark:0x15161a,style:3),Ad(s:"SOLVANE ENERGY",f:A,bg:0x101319,bg2:0x161b26,fg:0x35e0c4,mark:0x35e0c4,style:2),
 Ad(s:"QUILLON BANK",f:AD,bg:0xc4122f,bg2:0xb00d28,fg:0xffffff,mark:0xffffff,style:4),Ad(s:"MIRAVELLE",f:B,bg:0x15161b,bg2:0x101116,fg:0xffffff,mark:0xc0a46b,style:0),
 Ad(s:"HEXALITE OPTICS",f:FM,bg:0x1d4ed8,bg2:0x173fb0,fg:0xffffff,mark:0x7fd4ff,style:4),Ad(s:"NORDSEE TIMING",f:A,bg:0x0b2f5c,bg2:0x0a2850,fg:0xffffff,mark:0x38b6e8,style:2),
 Ad(s:"BRAMBLE COLA",f:S,bg:0x7a0f3c,bg2:0x930f45,fg:0xffffff,mark:0xffb3cf,style:2),Ad(s:"ALPENGLOW",f:G,bg:0xf1efe9,bg2:0xe9e6dd,fg:0xa3161f,mark:0xa3161f,style:1),
 Ad(s:"KITEFORGE",f:I,bg:0x5b21b6,bg2:0x4a1a98,fg:0xffffff,mark:0xfacc15,style:3),Ad(s:"ORLO TELECOM",f:A,bg:0xffffff,bg2:0xf0f0f4,fg:0x6d1fd1,mark:0x6d1fd1,style:4),
 Ad(s:"OCTANE GRAND PRIX",f:H,bg:0x111318,bg2:0x111318,fg:0xffffff,mark:0xff5a0a,style:3),Ad(s:"VANTERRA HOTELS",f:D,bg:0x203246,bg2:0x1a2a3c,fg:0xf3ead9,mark:0xe9b872,style:0)]
let ar=canvas(4096,2048)
for (n,a) in ads.enumerated(){let r=NSRect(x:(n%2)*2048,y:2048-(n/2+1)*256,width:2048,height:256);clip(r){
    grad(r,a.bg,a.bg2,-90);let cy=r.midY;var t=r.insetBy(dx:240,dy:10)
    switch a.style{
    case 0:for s in [r.minX+130,r.maxX-130]{ring(s,cy,70,7,a.mark);ring(s,cy,54,3,a.mark);poly([(s,cy+44),(s+18,cy),(s,cy-44),(s-18,cy)],a.mark)}
    case 1:for k in 0..<4{let x=r.minX+40+CGFloat(k)*58;poly([(x,r.minY+20),(x+30,r.minY+20),(x+90,r.maxY-20),(x+60,r.maxY-20)],a.mark);let y=r.maxX-300+CGFloat(k)*58;poly([(y,r.minY+20),(y+30,r.minY+20),(y+90,r.maxY-20),(y+60,r.maxY-20)],a.mark)}
    case 2:for s in [r.minX+140,r.maxX-140]{for k in 0..<3{let o=CGFloat(k)*44;poly([(s-90,cy-60+o),(s+90,cy-20+o),(s+20,cy-34+o)],a.mark,1-0.25*CGFloat(k))}}
    case 3:poly([(r.minX,r.minY),(r.minX+150,r.minY),(r.minX+290,r.maxY),(r.minX,r.maxY)],a.mark);poly([(r.maxX,r.maxY),(r.maxX-150,r.maxY),(r.maxX-290,r.minY),(r.maxX,r.minY)],a.mark);t=r.insetBy(dx:300,dy:10)
    default:for s in [r.minX+130,r.maxX-130]{for k in 0..<4{let q=CGFloat(k)*CGFloat.pi/2+0.4;poly([(s,cy),(s+80*cos(q),cy+80*sin(q)),(s+80*cos(q+0.9),cy+80*sin(q+0.9))],a.mark)}}}
    text(a.s,t,a.f,190,a.fg,14)}}
save(ar,"NightAds.png")

let sr=canvas(4096,4096);fill(NSRect(x:0,y:0,width:4096,height:4096),0x050608)
func cell(_ x:CGFloat,_ yTop:CGFloat,_ w:CGFloat,_ h:CGFloat)->NSRect{NSRect(x:x,y:4096-yTop-h,width:w,height:h)}
// Shop fascias, seen lit from inside.
let shops:[(String,String,Int,Int)]=[("NOODLE HOUSE 88",F,0xb01218,0xffe9b0),("Café Lumière",S,0x1a1512,0xffd9a0),("PHARMACY +",A,0x0a7a3c,0xffffff),("ARCADE ZERO",I,0x1a0633,0x5ff5ff),("THE OWL ROOM",D,0x0b0b10,0xffc874),("KORVANE",D,0x0c3b2b,0xf0d9a0),("24H MARKET",A,0xffffff,0xe0301e),("RADIO TOKO",AI,0xffd21a,0x161616),
 ("BAO & BROTH",G,0xf4ede0,0xb3261e),("MIDNIGHT RECORDS",F,0x101018,0xff4c9d),("BANK QUILLON",AD,0xc4122f,0xffffff),("FLORA",B,0xf3efe8,0x2c5e3a),("SOUTH MARKET",A,0x123a6b,0xffffff),("GELATO SOLE",S,0xff8fb0,0xffffff),("PAWN · GOLD",I,0x221500,0xffc21a),("HOTEL OSTERLY",D,0x15161b,0xffffff),
 ("SUSHI MARU",F,0x0d0d10,0xffffff),("LEVEL UP",AI,0x2310a8,0x7dffcf),("DRY CLEAN",A,0x1b8fd6,0xffffff),("BOOKS & PAPER",B,0x35261a,0xf4e2c0),("STEAM BAR",H,0x3a0b0b,0xffb35a),("NORTH POINT",AD,0x20242c,0xffffff),("OPTIK HEX",FM,0xffffff,0x1d4ed8),("TAILOR WREN",D,0x26303a,0xf1e7d2),
 ("PIZZA FORNO",G,0x0f6b3a,0xffffff),("CLUB VERTIGO",AI,0x0a0014,0xff3df2),("ELECTRIC AVE",I,0x001a2e,0x42e8ff),("BARBER",A,0xf5f5f5,0x14234a),("TEA & SMOKE",B,0x1d2b22,0xd9f0c8),("KARAOKE BOX",G,0x5a0f7a,0xffe14d),("DENIM LAB",H,0x16294f,0xffffff),("NIGHT SCHOOL",AD,0x101319,0x9ad8ff)]
for (n,s) in shops.enumerated(){let r=cell(CGFloat(n%4)*1024,CGFloat(n/4)*128,1024,128);clip(r){fill(r,s.2);fill(NSRect(x:r.minX,y:r.minY,width:1024,height:5),s.3,0.6);text(s.0,r.insetBy(dx:40,dy:6),s.1,96,s.3,6,s.3)}}
// Vertical blade signs.
let blades:[(String,String,Int,Int)]=[("HOTEL",F,0x1a0308,0xff3b3b),("BAR",I,0x021a20,0x3df0ff),("NOODLES",A,0x2a0404,0xffd45a),("CINEMA",F,0x140822,0xff5ad1),("酒場",A,0x240505,0xff5a3c),("電気",A,0x04142a,0x59b8ff),("KARAOKE",G,0x18041e,0xf6ff5a),("OPEN",AI,0x03180c,0x5affa0),
 ("CASINO",I,0x260a00,0xffb02e),("JAZZ",D,0x0a0a1e,0x9d8bff),("GRILL",H,0x230800,0xff7a2e),("PARKING",A,0x04173a,0xffffff),("深夜",A,0x1c0226,0xff6cf0),("RECORDS",F,0x021c1a,0x4dffe0),("SPA",D,0x0c1f14,0xb8ffcf),("METRO",A,0x0c1c40,0xffffff)]
for (n,s) in blades.enumerated(){let r=cell(CGFloat(n)*256,1024,256,1024);clip(r){fill(r,s.2);let b=NSBezierPath(roundedRect:r.insetBy(dx:16,dy:16),xRadius:26,yRadius:26);b.lineWidth=9;rgb(s.3).setStroke();b.stroke()
    let q=Array(s.0);let step=(r.height-90)/CGFloat(q.count);for (k,c) in q.enumerated(){text(String(c),NSRect(x:r.minX+20,y:r.maxY-45-CGFloat(k+1)*step,width:216,height:step),s.1,min(200,step*0.92),s.3,0,s.3)}}}
// Video walls.
func car(_ x:CGFloat,_ y:CGFloat,_ k:CGFloat,_ c:Int){poly([(x-200*k,y),(x-196*k,y+34*k),(x-120*k,y+46*k),(x-52*k,y+88*k),(x+44*k,y+88*k),(x+120*k,y+50*k),(x+198*k,y+34*k),(x+206*k,y)],c);poly([(x-46*k,y+80*k),(x-100*k,y+48*k),(x+96*k,y+48*k),(x+40*k,y+80*k)],0x05070a);for q in [-122,126]{disc(x+CGFloat(q)*k,y+4*k,36*k,0x08090b);ring(x+CGFloat(q)*k,y+4*k,22*k,5*k,0xb8c0c8)}}
for n in 0..<16{let r=cell(CGFloat(n%4)*1024,2048+CGFloat(n/4)*512,1024,512);clip(r){let x=r.minX,y=r.minY
    switch n{
    case 0:grad(r,0x04332a,0x0b0f12,60);ring(x+290,y+256,190,16,0xe8c987);disc(x+290,y+256,176,0x0a1614);for k in 0..<12{let q=CGFloat(k)*CGFloat.pi/6;poly([(x+290+150*cos(q)-5,y+256+150*sin(q)),(x+290+168*cos(q),y+256+168*sin(q)),(x+290+150*cos(q)+5,y+256+150*sin(q))],0xf4e1b5)};poly([(x+284,y+250),(x+240,y+350),(x+296,y+262)],0xffffff);poly([(x+290,y+248),(x+420,y+290),(x+292,y+264)],0xffffff);disc(x+290,y+256,9,0xe8c987);text("KORVANE",NSRect(x:x+500,y:y+230,width:500,height:130),D,110,0xf4e1b5,8);text("time, held still",NSRect(x:x+500,y:y+150,width:500,height:70),"Didot-Italic",46,0xc9b88e,2)
    case 1:grad(r,0xff5a0a,0x4a0a2a,20);for k in 0..<9{poly([(x+CGFloat(k)*140-200,y),(x+CGFloat(k)*140-160,y),(x+CGFloat(k)*140+240,y+512),(x+CGFloat(k)*140+130,y+512)],0xffb04a,0.12)};car(x+640,y+90,1.7,0xffffff);text("OCTANE",NSRect(x:x+30,y:y+330,width:640,height:150),AI,150,0xffffff,4)
    case 2:grad(r,0x0b1f6b,0x3fb4ff,90);for k in 0..<5{disc(x+120+CGFloat(k)*210,y+30,120+CGFloat(k%3)*26,0xffffff,0.55)};poly([(x+330,y+250),(x+860,y+345),(x+770,y+250),(x+600,y+238)],0xffffff);poly([(x+520,y+275),(x+430,y+430),(x+500,y+425),(x+640,y+290)],0xe0234e);text("ZEPHYRA",NSRect(x:x+40,y:y+60,width:640,height:110),A,104,0x0b1f6b,6)
    case 3:grad(r,0xff2e88,0xffc02e,45);for k in 0..<7{ring(x+760,y+256,CGFloat(40+k*48),20,0xffffff,0.75-0.09*CGFloat(k))};text("KITEFORGE",NSRect(x:x+30,y:y+280,width:620,height:140),I,140,0xffffff,4);text("PLAY LOUDER",NSRect(x:x+30,y:y+170,width:560,height:80),A,62,0x3a0530,6)
    case 4:grad(r,0x7a0f3c,0xe2245e,80);for k in 0..<60{let q=CGFloat((k*379)%1024),w=CGFloat((k*173)%512);disc(x+q,y+w,CGFloat(4+k%9),0xffffff,0.35)};poly([(x+720,y+20),(x+870,y+20),(x+880,y+300),(x+830,y+390),(x+830,y+470),(x+760,y+470),(x+760,y+390),(x+710,y+300)],0x2a0514);fill(NSRect(x:x+712,y:y+140,width:166,height:110),0xffffff);text("Bramble",NSRect(x:x+712,y:y+140,width:166,height:110),S,48,0xb00d45,0);text("Bramble Cola",NSRect(x:x+40,y:y+200,width:620,height:200),S,150,0xffffff,0)
    case 5:grad(r,0x03060f,0x0a2a4d,90);poly([(x,y),(x+200,y+190),(x+320,y+110),(x+520,y+330),(x+700,y+150),(x+820,y+240),(x+1024,y)],0x123c63);poly([(x+520,y+330),(x+455,y+255),(x+520,y+275),(x+590,y+255)],0xffffff);disc(x+840,y+390,54,0xfff1cf);text("ALPENGLOW",NSRect(x:x+40,y:y+20,width:944,height:120),G,96,0xffffff,6)
    case 6:fill(r,0xf5c400);for k in 0..<12{poly([(x+CGFloat(k)*90,y),(x+CGFloat(k)*90+44,y),(x+CGFloat(k)*90+84,y+90),(x+CGFloat(k)*90+40,y+90)],0x111111)};ring(x+820,y+300,130,64,0x141414);ring(x+820,y+300,72,10,0x8a8a8a);text("VELDRIN",NSRect(x:x+30,y:y+270,width:620,height:150),AI,150,0x101010,2);text("GRIPS THE NIGHT",NSRect(x:x+30,y:y+140,width:600,height:90),A,64,0xc81420,2)
    case 7:grad(r,0x120024,0x3a0a6b,90);for k in 0..<18{let q=CGFloat(k);fill(NSRect(x:x+20+q*56,y:y+30,width:36,height:CGFloat(60+(k*97)%330)),[0x42e8ff,0xff3df2,0xffe14d][k%3],0.85)};text("CLUB VERTIGO",NSRect(x:x+40,y:y+330,width:944,height:150),I,130,0xffffff,8,0xff3df2)
    case 8:grad(r,0xf2efe8,0xcfd8dc,90);disc(x+770,y+256,170,0x35e0c4);disc(x+770,y+256,120,0xf2efe8);poly([(x+790,y+420),(x+690,y+240),(x+765,y+250),(x+745,y+90),(x+850,y+285),(x+775,y+275)],0x101319);text("SOLVANE",NSRect(x:x+30,y:y+250,width:580,height:130),A,120,0x101319,2);text("power, all night",NSRect(x:x+30,y:y+160,width:560,height:80),FM,54,0x2a7f72,2)
    case 9:grad(r,0x1a1410,0x6b4a2a,30);disc(x+780,y+230,150,0x2a160c);disc(x+780,y+230,128,0xc98a4b);disc(x+780,y+230,60,0xf0d2a8,0.8);text("Café Lumière",NSRect(x:x+30,y:y+230,width:600,height:170),S,120,0xffe3b8,0);text("OPEN UNTIL SUNRISE",NSRect(x:x+40,y:y+130,width:560,height:70),AD,42,0xf0d2a8,6)
    case 10:grad(r,0x6d1fd1,0x1c0a5e,45);for k in 0..<6{ring(x+800,y+80,CGFloat(70+k*62),14,0xffffff,0.8-0.12*CGFloat(k))};text("ORLO",NSRect(x:x+40,y:y+220,width:560,height:220),A,220,0xffffff,4);text("SIGNAL EVERYWHERE",NSRect(x:x+40,y:y+110,width:560,height:80),AD,48,0xd8c4ff,4)
    case 11:fill(r,0x08090c);for k in 0..<40{fill(NSRect(x:x+CGFloat(k*26),y:y,width:13,height:512),0xff3b1f,0.05+0.02*CGFloat(k%5))};text("RACE NIGHT",NSRect(x:x+30,y:y+230,width:964,height:220),H,230,0xffffff,4);text("OCTANE GRAND PRIX",NSRect(x:x+30,y:y+90,width:964,height:110),AI,90,0xff5a0a,4)
    case 12:grad(r,0x0a2f5c,0x0a1220,90);text("1:21.408",NSRect(x:x+30,y:y+190,width:964,height:240),"HelveticaNeue-Bold",220,0xffffff,0);text("NORDSEE TIMING",NSRect(x:x+30,y:y+60,width:964,height:100),A,70,0x38b6e8,8)
    case 13:grad(r,0xf7e8d8,0xe9b8a0,90);poly([(x+640,y+60),(x+900,y+60),(x+900,y+330),(x+640,y+330)],0xffffff,0.8);poly([(x+720,y+330),(x+820,y+330),(x+820,y+430),(x+720,y+430)],0x2a1a16);fill(NSRect(x:x+650,y:y+70,width:240,height:150),0xd98a5a,0.8);text("MIRAVELLE",NSRect(x:x+30,y:y+250,width:560,height:130),B,130,0x2a1a16,10);text("eau de nuit",NSRect(x:x+30,y:y+160,width:560,height:80),"Didot-Italic",60,0x6b3a2a,2)
    case 14:grad(r,0x001a2e,0x003a5e,90);for k in 0..<6{for j in 0..<11{let q=CGFloat(j)*96+(k%2==0 ? 0:48),w=CGFloat(k)*84+30;poly([(x+q,y+w+48),(x+q+42,y+w+24),(x+q+42,y+w-24),(x+q,y+w-48),(x+q-42,y+w-24),(x+q-42,y+w+24)],0x42e8ff,0.05+0.05*CGFloat((k*7+j*5)%8))}};text("HEXALITE",NSRect(x:x+30,y:y+190,width:964,height:200),FM,170,0xffffff,16)
    default:grad(r,0x101a2a,0xe9803a,-90);disc(x+512,y+170,150,0xffd9a0);poly([(x,y),(x,y+120),(x+160,y+150),(x+300,y+90),(x+520,y+140),(x+720,y+80),(x+1024,y+150),(x+1024,y)],0x140d14);text("VANTERRA HOTELS",NSRect(x:x+30,y:y+340,width:964,height:120),D,90,0xffffff,8)}
}}
save(sr,"NightSigns.png")
'''

def draw()->None:
    """Redraws only when this file changed, so bakes stay quick."""
    OUT.mkdir(parents=True,exist_ok=True);files=[OUT/'NightAds.png',OUT/'NightSigns.png'];source=Path(__file__)
    if all(f.is_file() and f.stat().st_mtime>source.stat().st_mtime for f in files):return
    with tempfile.TemporaryDirectory(prefix='night-signs-') as folder:
        code=Path(folder)/'signs.swift';code.write_text(SWIFT);tool=Path(folder)/'signs'
        subprocess.run(['swiftc','-O',str(code),'-o',str(tool)],check=True);subprocess.run([str(tool),str(OUT)],check=True)

if __name__=='__main__':draw()
