#!/usr/bin/env python3
"""Draws the stage boards: one 2048 px atlas per stage. Usage: wild_signs.py [forest ...]

  rows 0-1   eight 512 px squares: jump, bend left, bend right, caution, number, spectators, slow, finish
  rows 4-7   four 2048 x 256 banners
"""
import subprocess,sys,tempfile
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
SQUARES=('jump','left','right','caution','number','crowd','slow','finish')
THEMES={
    'forest':('F2B705','14171A',('PINE RIDGE RALLY','TORRENT FUELS','NORDSEE TIMING','OCTANE'),('12382A','0D4F3C','0B2F5C','E8590C')),
    'blossom':('F2B705','14171A',('BLOSSOM PASS','HANAMI RALLY','NORDSEE TIMING','OCTANE'),('8E1B2C','B8455F','0B2F5C','E8590C')),
    'alpine':('F2B705','14171A',('ALPINE PASS','ALPENGLOW','NORDSEE TIMING','OCTANE'),('17335C','A3161F','0B2F5C','E8590C')),
}
def square(name):
    """u0, v0, u1, v1 of a square board."""
    k=SQUARES.index(name);c,r=k%4,k//4;e=.004;return c/4+e,r/4+e,(c+1)/4-e,(r+1)/4-e
def banner(k):return .004,.5+(k%4)/8+.004,.996,.5+(k%4+1)/8-.004

SWIFT=r'''
import AppKit
let a=CommandLine.arguments,S=2048
let rep=NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:S,pixelsHigh:S,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:rep)
func rgb(_ s:String)->NSColor{let h=Int(s,radix:16)!;return NSColor(deviceRed:CGFloat(h>>16&255)/255,green:CGFloat(h>>8&255)/255,blue:CGFloat(h&255)/255,alpha:1)}
func text(_ s:String,_ r:NSRect,_ size:CGFloat,_ c:NSColor){let t=NSAttributedString(string:s,attributes:[.font:NSFont(name:"HelveticaNeue-CondensedBlack",size:size) ?? NSFont.boldSystemFont(ofSize:size),.foregroundColor:c,.kern:4]);let m=t.size();t.draw(at:NSPoint(x:r.midX-m.width/2,y:r.midY-m.height/2))}
let back=rgb(a[2]),ink=rgb(a[3])
func cell(_ k:Int)->NSRect{NSRect(x:k%4*512,y:S-(k/4+1)*512,width:512,height:512)}
func path(_ r:NSRect,_ p:[(CGFloat,CGFloat)],_ close:Bool=true)->NSBezierPath{let b=NSBezierPath();b.move(to:NSPoint(x:r.minX+p[0].0,y:r.minY+p[0].1));for q in p.dropFirst(){b.line(to:NSPoint(x:r.minX+q.0,y:r.minY+q.1))};if close{b.close()};return b}
for k in 0..<8{let r=cell(k);back.setFill();r.fill();ink.setStroke();let e=NSBezierPath(rect:r.insetBy(dx:22,dy:22));e.lineWidth=16;e.stroke();ink.setFill()
 switch k{
 case 0:path(r,[(70,190),(290,330),(330,330),(330,190)]).fill();let b=NSBezierPath();b.move(to:NSPoint(x:r.minX+250,y:r.minY+372));b.curve(to:NSPoint(x:r.minX+430,y:r.minY+250),controlPoint1:NSPoint(x:r.minX+340,y:r.minY+450),controlPoint2:NSPoint(x:r.minX+420,y:r.minY+390));b.lineWidth=22;b.setLineDash([34,20],count:2,phase:0);b.stroke();text("JUMP",NSRect(x:r.minX,y:r.minY+40,width:512,height:130),130,ink)
 case 1,2:r.fill();back.setFill();for n in 0..<2{let x=CGFloat(n)*190;let p:[(CGFloat,CGFloat)]=[(80+x,60),(180+x,60),(330+x,256),(180+x,452),(80+x,452),(230+x,256)];path(r,k==2 ? p:p.map{(512-$0.0,$0.1)}).fill()}
 case 3:path(r,[(256,440),(80,130),(432,130)]).fill();back.setFill();path(r,[(256,385),(128,158),(384,158)]).fill();text("!",NSRect(x:r.minX,y:r.minY+140,width:512,height:170),210,ink)
 case 4:text("SS",NSRect(x:r.minX,y:r.minY+270,width:512,height:180),190,ink);text("7",NSRect(x:r.minX,y:r.minY+50,width:512,height:230),260,ink)
 case 5:text("STAND",NSRect(x:r.minX,y:r.minY+280,width:512,height:140),130,ink);text("BACK",NSRect(x:r.minX,y:r.minY+110,width:512,height:140),130,ink)
 case 6:text("SLOW",NSRect(x:r.minX,y:r.minY,width:512,height:512),160,ink)
 default:for i in 0..<8{for j in 0..<8 where (i+j)%2==0{NSRect(x:r.minX+CGFloat(i*64),y:r.minY+CGFloat(j*64),width:64,height:64).fill()}}}}
for k in 0..<4{let r=NSRect(x:0,y:S/2-(k+1)*256,width:S,height:256);rgb(a[8+k]).setFill();r.fill();NSColor.white.setFill();NSRect(x:r.minX,y:r.minY+18,width:r.width,height:8).fill();NSRect(x:r.minX,y:r.maxY-26,width:r.width,height:8).fill()
 for side in [CGFloat(60),CGFloat(1790)]{for i in 0..<3{let x=side+CGFloat(i)*56;back.setFill();path(NSRect(x:x,y:r.minY+58,width:1,height:1),[(0,0),(34,0),(84,140),(50,140)]).fill()}}
 text(a[4+k],r,170,.white)}
try! rep.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:a[1]))
'''
def draw(key:str)->Path:
    out=ROOT/f'GeneratedInput/tracks/{key}/Signs.png'
    if out.is_file() and out.stat().st_mtime>Path(__file__).stat().st_mtime:return out
    out.parent.mkdir(parents=True,exist_ok=True);back,ink,names,colours=THEMES[key]
    with tempfile.TemporaryDirectory() as folder:
        source=Path(folder)/'signs.swift';source.write_text(SWIFT);subprocess.run(['swift',str(source),str(out),back,ink,*names,*colours],check=True)
    return out
if __name__=='__main__':
    for k in sys.argv[1:] or THEMES:print(draw(k))
