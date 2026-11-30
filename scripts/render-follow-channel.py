#!/usr/bin/env python3
"""Render the "follow the channel" overlays (A pill, B card, C line) as transparent WebM VP9 alpha (optional ProRes 4444),
synthesise the click/pop/bell cues, optionally build opaque previews over a real video, and write a manifest.
Needs Pillow, numpy and ffmpeg. The alpha files carry no audio; the cues are separate .wav files."""
from pathlib import Path
import argparse,hashlib,json,math,re,subprocess,tempfile,wave
import numpy as np
from PIL import Image,ImageChops,ImageDraw,ImageFilter,ImageFont

ROOT=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser()
parser.add_argument('--out',type=Path,default=ROOT/'out/broadcast')
parser.add_argument('--fps',type=int,default=60)
parser.add_argument('--only',default='ABC',help='Variants to render, e.g. A or BC')
parser.add_argument('--prores',action='store_true',help='Also write ProRes 4444 .mov files for editors (large)')
parser.add_argument('--source',type=Path,help='Video for the opaque previews (skipped when omitted)')
parser.add_argument('--clip',type=float,default=8,help='Preview clip length in seconds')
args=parser.parse_args()

W,H,SS=1920,1080,2
FONTS=ROOT/'packages/ui/src/fonts'
KIT={'source':'https://github.com/shipshitshow/vault/tree/master/brand','tokens_version':'2026-10-15','commit':'f43b6ffa60ae4766ae3db0f56ed78a52bcc4cd91','vault_head_used_for_assets':'71b8ca235bfc689457d48615c9e3550ed103abd8'}
INK,WHITE,RED=(13,13,13),(255,255,255),(232,59,59)
CARD,ELEV,BORDER,MUTED,SECOND=(26,26,26),(20,20,20),(48,48,48),(170,170,170),(208,208,208)
HANDLE='@ShipShitShow'
BOTTOM=896  # lowest solid pixel; YouTube captions sit below roughly y=950
SR=48000
# Default preview placements for episode 261103 v7b: (clip start in the source, seconds into the clip where the overlay starts)
PLACEMENTS={'A':(551.0,0.85),'B':(161.0,1.0),'C':(329.0,1.0)}

def bezier(x,p1x=.76,p1y=0,p2x=.24,p2y=1):
 lo,hi=0.,1.
 for _ in range(40):
  t=(lo+hi)/2;bx=3*(1-t)**2*t*p1x+3*(1-t)*t*t*p2x+t**3
  lo,hi=(t,hi) if bx<x else (lo,t)
 t=(lo+hi)/2;return 3*(1-t)**2*t*p1y+3*(1-t)*t*t*p2y+t**3
def ease(a,b,t):return a+(b-a)*bezier(min(max(t,0),1))
def out(t):return bezier(min(max(t,0),1),.22,1,.36,1)
def span(t,a,b):return min(max((t-a)/(b-a),0),1)
def mix(c1,c2,u):return tuple(round(a+(b-a)*u) for a,b in zip(c1,c2))
def pop(u):return 1+.38*math.sin(math.pi*min(max(u,0),1))*(1-.45*u) if 0<=u<=1 else 1

_fonts={}
def font(weight,size):
 key=(weight,size)
 if key not in _fonts:_fonts[key]=ImageFont.truetype(str(FONTS/f'SpaceGrotesk-{weight}.ttf'),round(size*SS))
 return _fonts[key]
def tw(text,weight,size):return font(weight,size).getlength(text)/SS

class G:
 """A transparent layer covering box=(x,y,w,h) in 1080p coordinates, drawn at SS times that size."""
 def __init__(s,box):
  s.ox,s.oy,s.w,s.h=box;s.img=Image.new('RGBA',(s.w*SS,s.h*SS),(0,0,0,0));s.d=ImageDraw.Draw(s.img)
 def new(s):return G((s.ox,s.oy,s.w,s.h))
 def p(s,x,y):return ((x-s.ox)*SS,(y-s.oy)*SS)
 def rrect(s,x0,y0,x1,y1,r,fill=None,outline=None,width=1):
  s.d.rounded_rectangle([*s.p(x0,y0),*s.p(x1,y1)],r*SS,fill=fill,outline=outline,width=round(width*SS))
 def circle(s,cx,cy,r,fill=None,outline=None,width=1):
  s.d.ellipse([*s.p(cx-r,cy-r),*s.p(cx+r,cy+r)],fill=fill,outline=outline,width=round(width*SS))
 def text(s,x,y,t,weight,size,fill,anchor='lm'):s.d.text(s.p(x,y),t,font=font(weight,size),fill=fill,anchor=anchor)
 def line(s,pts,fill,width,closed=False):
  q=[s.p(*a) for a in pts]+([s.p(*pts[0])] if closed else [])
  s.d.line(q,fill=fill,width=round(width*SS),joint='curve')
  for a in (q[0],q[-1]):s.d.ellipse([a[0]-width*SS/2,a[1]-width*SS/2,a[0]+width*SS/2,a[1]+width*SS/2],fill=fill)
 def poly(s,pts,fill):s.d.polygon([s.p(*a) for a in pts],fill=fill)
 def paste(s,o,alpha=1):
  im=o.img
  if alpha<1:im=im.copy();im.putalpha(im.getchannel('A').point(lambda v:round(v*alpha)))
  if im.size!=s.img.size or (o.ox,o.oy)!=(s.ox,s.oy):
   full=Image.new('RGBA',s.img.size,(0,0,0,0));full.paste(im,(round((o.ox-s.ox)*SS),round((o.oy-s.oy)*SS)));im=full
  s.img=Image.alpha_composite(s.img,im);s.d=ImageDraw.Draw(s.img)

def xform(im,cx,cy,sc=1,rot=0,dx=0,dy=0):
 """Scale by sc and rotate by rot degrees about (cx,cy) in the image's own pixels, then shift by (dx,dy)."""
 th=math.radians(rot);c,s_=math.cos(th),math.sin(th)
 return im.transform(im.size,Image.AFFINE,(c/sc,s_/sc,cx+(c*(-cx-dx)+s_*(-cy-dy))/sc,-s_/sc,c/sc,cy+(-s_*(-cx-dx)+c*(-cy-dy))/sc),Image.BICUBIC)

def asterisk(g,cx,cy,size,color=WHITE):
 k=size/96
 for ang in (0,60,120):
  a=math.radians(ang);pts=[]
  for x,y in ((-10,-44),(10,-44),(10,44),(-10,44)):
   pts.append((cx+(x*math.cos(a)-y*math.sin(a))*k,cy+(x*math.sin(a)+y*math.cos(a))*k))
  g.poly(pts,color)

# Icons are drawn in a 64-unit square centred on (cx,cy) at the given pixel size.
def icon(g,kind,cx,cy,size,color,filled=False,sc=1,rot=0,pivot=(0,0)):
 t=G((round(cx-size),round(cy-size),round(size*2),round(size*2)));k=size/64
 P=lambda x,y:(cx+(x-32)*k,cy+(y-32)*k);w=3.4*k*1.0
 def shape(pts,fill=filled):
  q=[P(*a) for a in pts]
  if fill:t.poly(q,color)
  t.line(q,color,w,closed=True)
 if kind=='bell':
  arc=[(32+16*math.cos(math.radians(a)),26+16*math.sin(math.radians(a))) for a in range(180,361,12)]
  shape(arc+[(49,36),(53,45),(56,48),(56,50),(8,50),(8,48),(11,45),(15,36)])
  e=[P(26,52),P(38,52),P(36,59),P(28,59)];t.poly(e,color) if filled else t.line(e,color,w,closed=True)
  t.circle(*P(32,8),3.4*k,fill=color)
 elif kind=='like':
  t.rrect(*P(5,29),*P(18,57),3*k,fill=color if filled else None,outline=color,width=w)
  shape([(22,30),(30,12),(36,10),(40,14),(37,28),(54,28),(58,32),(55,52),(51,56),(22,56)])
 elif kind=='share':
  n=[(47,14),(15,32),(47,50)]
  t.line([P(*n[0]),P(*n[1]),P(*n[2])],color,w)
  for a in n:t.circle(*P(*a),6.5*k,fill=color if filled else INK,outline=color,width=w)
 if sc!=1 or rot:
  px,py=(t.p(cx+pivot[0]*size,cy+pivot[1]*size));t.img=xform(t.img,px,py,sc,rot);t.d=ImageDraw.Draw(t.img)
 g.paste(t)

def cursor(g,x,y,sc=1,alpha=1):
 t=G((round(x-8),round(y-8),70,80));pts=[(0,0),(0,26),(6.5,20.2),(11,30),(15,28.4),(10.6,18.8),(19,18.8)]
 q=[(x+px*1.25,y+py*1.25) for px,py in pts];t.poly(q,WHITE);t.line(q,INK,2.6,closed=True)
 t.img=xform(t.img,t.p(x,y)[0],t.p(x,y)[1],sc);t.d=ImageDraw.Draw(t.img);g.paste(t,alpha)

def ring(g,cx,cy,r,color,width,alpha):
 if alpha<=0:return
 t=g.new();t.circle(cx,cy,r,outline=color,width=width);g.paste(t,alpha)
def rrring(g,x0,y0,x1,y1,rad,grow,color,width,alpha):
 if alpha<=0:return
 t=g.new();t.rrect(x0-grow,y0-grow,x1+grow,y1+grow,rad+grow,outline=color,width=width);g.paste(t,alpha)

def bell_waves(g,cx,cy,u,r0=26):
 for i,delay in enumerate((0,.2)):
  v=span(u,delay,delay+.6)
  if 0<v<1:
   t=g.new();r=r0+16*out(v)+i*7
   for a0,a1 in ((150,210),(-30,30)):t.d.arc([*t.p(cx-r,cy-r),*t.p(cx+r,cy+r)],a0,a1,fill=RED,width=round(3*SS))
   g.paste(t,(1-v)*.9)
def bell_angle(u):return 24*math.exp(-3.2*u)*math.sin(2*math.pi*6.5*u) if u>=0 else 0

def shadowed(g,rects,rad,alpha=.5,blur=14,dy=8):
 sh=g.new()
 for r in rects:sh.rrect(r[0],r[1]+dy,r[2],r[3]+dy,rad,fill=(0,0,0,255))
 sh.img=sh.img.filter(ImageFilter.GaussianBlur(blur*SS));g.paste(sh,alpha)

# ---- variants. Each: box, duration, static(), frame(base,t)->G, env(t)->(alpha,dx,dy,scale), cues (seconds, kind, pitch) ----
def variant_A(nofade=False):
 hw=tw(HANDLE,'Bold',32);BW,BH=206,62
 PW=14+76+18+hw+28+BW+14+60+14;px0=960-PW/2;py0=750;PH=100;cy=py0+PH/2
 bx0=px0+14+76+18+hw+28;by0=cy-BH/2;bcx=bx0+BW/2;bellx=bx0+BW+14+30
 box=(428,650,1064,280);g=G(box)
 shadowed(g,[(px0,py0,px0+PW,py0+PH)],PH/2)
 g.rrect(px0,py0,px0+PW,py0+PH,PH/2,fill=INK+(255,),outline=BORDER,width=2)
 g.circle(px0+14+38,cy,38,fill=INK,outline=WHITE,width=2.5);asterisk(g,px0+14+38,cy,46)
 g.text(px0+14+76+18,cy,HANDLE,'Bold',32,WHITE)
 tc=2.0;target=(bcx,cy)
 def frame(t):
  f=G(box);f.img=g.img.copy();f.d=ImageDraw.Draw(f.img)
  press=span(t,tc-.03,tc+.04)*(1-span(t,tc+.08,tc+.16)) if tc-.03<=t<=tc+.16 else 0
  col=WHITE if t<tc else (RED if t<tc+.1 else mix(RED,(42,42,42),span(t,tc+.1,tc+.55)))
  ins=3*press;label='Subscribe' if t<tc+.04 else 'Subscribed'
  f.rrect(bx0+ins,by0+ins,bx0+BW-ins,by0+BH-ins,BH/2,fill=col,outline=mix(WHITE,(120,120,120),span(t,tc+.1,tc+.55)) if t>=tc+.1 else None,width=2)
  f.text(bcx,cy+1,label,'Medium',28,INK if t<tc else WHITE,'mm')
  rrring(f,bx0,by0,bx0+BW,by0+BH,BH/2,22*out(span(t,tc,tc+.45)),RED,3,.9*(1-span(t,tc,tc+.45)) if t>=tc else 0)
  u=t-(tc+.12);f.circle(bellx,cy,30,fill=CARD,outline=BORDER,width=2)
  icon(f,'bell',bellx,cy,38,WHITE if u>=0 else MUTED,filled=u>=0,rot=bell_angle(u),pivot=(0,-.38))
  if u>=0:
   bell_waves(f,bellx,cy,u);f.circle(bellx+13,cy-14,6*pop(u/.3),fill=RED)
  # cursor drifts in on a curve, clicks at tc, then fades out
  v=out(span(t,1.0,1.95));sx,sy=1250,812;mx,my=(sx+target[0])/2+30,max(sy,target[1])+30
  x=(1-v)**2*sx+2*(1-v)*v*mx+v*v*target[0];y=(1-v)**2*sy+2*(1-v)*v*my+v*v*target[1]
  fade=span(t,.85,1.1)*(1-span(t,2.6,3.0));drift=span(t,2.6,3.0)
  if nofade:fade=1.0 if .85<=t<2.6 else 0.0;drift=0
  cursor(f,x+30*drift+4,y+22*drift+3,sc=1-.12*press,alpha=fade)
  return f
 env=lambda t:(span(t,0,.3)*(1-span(t,4.0,4.4)),0,36*(1-out(span(t,0,.5)))+24*bezier(span(t,3.95,4.4)),.96+.04*out(span(t,0,.5))-.03*span(t,3.95,4.4))
 if nofade:env=lambda t:(1.0 if 1/60<=t<4.0 else 0.0,0,0,.88+.12*out(span(t,0,.25)))  # hard cut in/out, scale-pop, no alpha fade
 return dict(name='D' if nofade else 'A',box=box,duration=4.6,frame=frame,env=env,
  cues=[(tc,'click',1),(tc+.08,'click_up',1),(tc+.12,'bell',1)],focus='subscribe click at %.2f s'%tc,rect=(px0,py0,px0+PW,py0+PH),click_s=tc)

def variant_B():
 CW,CH=560,240;x0,y0=1872-CW,BOTTOM-8-CH;box=(1232,y0-50,688,CH+110);g=G(box)
 shadowed(g,[(x0,y0,x0+CW,y0+CH)],30,.55)
 g.rrect(x0,y0,x0+CW,y0+CH,30,fill=ELEV+(255,),outline=BORDER,width=2)
 g.circle(x0+28+34,y0+28+34,34,fill=INK,outline=WHITE,width=2.5);asterisk(g,x0+28+34,y0+28+34,40)
 g.text(x0+28+68+16,y0+28+34,HANDLE,'Bold',34,WHITE)
 by=y0+28+68+22;items=[('like','Like',1.25),('share','Share',1.95),('bell','Subscribe',2.65)]
 xs=[x0+28+i*172 for i in range(3)]
 def frame(t):
  f=G(box);f.img=g.img.copy();f.d=ImageDraw.Draw(f.img)
  for (kind,label,tk),bx in zip(items,xs):
   u=t-tk;on=u>=0;flash=1-span(u,.0,.18) if on else 0
   fill=mix(CARD,RED,flash) if on else CARD
   if on:rrring(f,bx,by,bx+160,by+94,22,26*out(span(u,0,.5)),RED,3,.9*(1-span(u,0,.5)))
   f.rrect(bx,by,bx+160,by+94,22,fill=fill,outline=RED if on and u>.18 else BORDER,width=3 if on and u>.18 else 2)
   ic,ang=(WHITE if on else MUTED),0
   if kind=='bell' and on:ang=bell_angle(u)
   icon(f,kind,bx+80,by+34,38,ic,filled=on,sc=pop(u/.4) if on else 1,rot=ang,pivot=(0,-.38) if kind=='bell' else (0,0))
   if kind=='like' and 0<u<.4:
    r=span(u,0,.4);t_=f.new()
    for a in range(-60,61,40):
     c,s_=math.cos(math.radians(a-90)),math.sin(math.radians(a-90))
     t_.line([(bx+80+c*(32+8*r),by+34+s_*(32+8*r)),(bx+80+c*(42+14*r),by+34+s_*(42+14*r))],RED,3)
    f.paste(t_,1-r)
   if kind=='bell' and on:bell_waves(f,bx+80,by+34,u,r0=34)
   f.text(bx+80,by+74,'Subscribed' if kind=='bell' and on else label,'Medium',21,WHITE if on else MUTED,'mm')
  return f
 return dict(name='B',box=box,duration=4.8,frame=frame,env=lambda t:(span(t,0,.35)*(1-span(t,4.25,4.7)),90*(1-out(span(t,0,.55)))+90*bezier(span(t,4.25,4.7)),0,1),
  cues=[(1.25,'pop',1),(1.95,'pop',1.12),(2.65,'pop',1.26),(2.7,'bell',1)],focus='ticks at 1.25/1.95/2.65 s',rect=(x0,y0,x0+CW,y0+CH),click_s=1.25)

def variant_C():
 words=['Like','Share','Subscribe'];gap=30;wx=[];wsz=30
 rowW=40+14+sum(tw(w,'Medium',wsz) for w in words)+gap*2;topW=26+10+tw(HANDLE,'Bold',26)
 CW=round(max(rowW,topW)+60);CH=124;x0,y0=1872-CW,BOTTOM-8-CH;box=(x0-50,y0-50,CW+98,CH+100);g=G(box)
 shadowed(g,[(x0,y0,x0+CW,y0+CH)],36,.5)
 g.rrect(x0,y0,x0+CW,y0+CH,36,fill=INK+(255,),outline=BORDER,width=2)
 asterisk(g,x0+30+13,y0+32,26);g.text(x0+30+36,y0+32,HANDLE,'Bold',26,WHITE)
 ry=y0+88;bellx=x0+30+20;x=bellx+20+14;slots=[]
 for w in words:
  L=tw(w,'Medium',wsz);slots.append((w,x,L));x+=L+gap
 ticks=[1.0,1.45,1.9]
 def frame(t):
  f=G(box);f.img=g.img.copy();f.d=ImageDraw.Draw(f.img)
  u3=t-ticks[2]
  icon(f,'bell',bellx,ry,40,WHITE if u3>=0 else MUTED,filled=u3>=0,rot=bell_angle(u3),pivot=(0,-.38))
  if u3>=0:bell_waves(f,bellx,ry,u3,r0=28)
  for (w,wx_,L),tk in zip(slots,ticks):
   u=t-tk;on=u>=0
   if on and u<.35:
    t_=f.new();t_.rrect(wx_-14,ry-22,wx_+L+14,ry+22,18,fill=RED);f.paste(t_,1-span(u,.05,.35))
   f.text(wx_,ry,w,'Medium',wsz,WHITE if on else MUTED)
   if on:f.d.rectangle([*f.p(wx_,ry+24),*f.p(wx_+L*out(span(u,0,.2)),ry+27)],fill=RED)
  return f
 return dict(name='C',box=box,duration=3.8,frame=frame,env=lambda t:(span(t,0,.35)*(1-span(t,3.3,3.7)),0,22*(1-out(span(t,0,.45)))+16*bezier(span(t,3.3,3.7)),1),
  cues=[(1.0,'pop',1),(1.45,'pop',1.12),(1.9,'pop',1.26),(1.95,'bell',1)],focus='ticks at 1.0/1.45/1.9 s',rect=(x0,y0,x0+CW,y0+CH),click_s=1.0)

# ---- sound: original synthesis, nothing sampled ----
def env_exp(n,tau):return np.exp(-np.arange(n)/SR/tau)
def synth(kind,pitch=1.):
 rng=np.random.default_rng(7)
 if kind in('click','click_up'):
  n=int(.12*SR);t=np.arange(n)/SR;amp=1 if kind=='click' else .55
  nz=np.diff(rng.standard_normal(n+1))*env_exp(n,.0014)
  return amp*(.7*nz*.5+.55*np.sin(2*np.pi*(2400 if kind=='click' else 1900)*t)*env_exp(n,.005)+.45*np.sin(2*np.pi*170*t)*env_exp(n,.018))
 if kind=='pop':
  n=int(.22*SR);t=np.arange(n)/SR;f=520*pitch*np.exp(-t*7.5);ph=2*np.pi*np.cumsum(f)/SR
  e=np.minimum(t/.002,1)*env_exp(n,.05);return .9*np.sin(ph)*e+.35*np.diff(rng.standard_normal(n+1))*env_exp(n,.002)
 if kind=='bell':
  n=int(1.8*SR);t=np.arange(n)/SR;y=np.zeros(n);f0=1318.5
  for r,a,tau in ((1,1,.9),(2.756,.45,.5),(5.404,.22,.28),(8.933,.1,.14)):y+=a*np.sin(2*np.pi*f0*r*t)*env_exp(n,tau)
  return .8*y*np.minimum(t/.003,1)
def measure(path):
 r=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',str(path),'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
 tail=r[r.rfind('Summary:'):];return float(re.search(r'I:\s+(-?[\d.]+) LUFS',tail).group(1)),float(re.search(r'Peak:\s+(-?[\d.]+) dBFS',tail).group(1))
def write_wav(path,y,lufs=-18,pad=0):
 y=np.concatenate([y,np.zeros(int(pad*SR))]);pcm=lambda a:np.clip(a*32767,-32768,32767).astype('<i2')
 def put(a):
  with wave.open(str(path),'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes(pcm(a).tobytes())
 put(y/max(np.abs(y).max(),1e-9)*.5);cur,_=measure(path);y=y/max(np.abs(y).max(),1e-9)*.5*10**((lufs-cur)/20)
 peak=np.abs(y).max()
 if peak>10**(-1/20):y=y/peak*10**(-1/20)  # keep sample peak under -1 dBFS
 put(y);i,p=measure(path);return {'integrated_lufs':i,'peak_dbfs':p}
def cue_track(cues,dur):
 y=np.zeros(int(dur*SR))
 for tm,kind,pitch in cues:
  s=synth(kind,pitch);i=int(tm*SR);y[i:i+len(s)]+=s[:len(y)-i]
 return y

def ffmpeg(*a):subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y',*a],check=True)
def decoded_alpha(path,n,tmp):
 png=tmp/f'check-{n}.png';ffmpeg('-c:v','libvpx-vp9','-i',str(path),'-vf',f'select=eq(n\\,{n})','-frames:v','1',str(png))
 return Image.open(png).getchannel('A').getextrema()
def md5(p):return hashlib.md5(Path(p).read_bytes()).hexdigest()

args.out.mkdir(parents=True,exist_ok=True)
manifest={'kit':KIT,'colors':{'ink':'#0D0D0D','white':'#FFFFFF','accent_red':'#E83B3B','surface_card':'#1A1A1A','surface_border':'#303030','text_muted':'#AAAAAA'},
 'fonts':{'family':'Space Grotesk','files':['SpaceGrotesk-Bold.ttf','SpaceGrotesk-Medium.ttf'],'source':'packages/ui/src/fonts (OFL)'},
 'logo':'white six-arm asterisk, drawn from brand/assets/asterisk-white.svg geometry (3 bars 20x88 at 0/60/120 deg in a 96 box)',
 'handle':HANDLE,'fps':args.fps,'safe_zones':{'caption_zone_below_y':950,'lowest_solid_pixel_allowed':BOTTOM,'name_tag_clearance_px':48},
 'audio_in_alpha_video':False,'watch_review':'pending','variants':{}}
sfx={}
for kind,pitch in (('click',1),('pop',1),('bell',1)):
 p=args.out/f'follow-channel-sfx-{kind}.wav';sfx[kind]=write_wav(p,synth(kind,pitch),pad=.4 if kind!='bell' else 0)|{'file':p.name}
manifest['sfx']=sfx
with tempfile.TemporaryDirectory() as tmp:
 tmp=Path(tmp)
 for make in (variant_A,variant_B,variant_C,lambda:variant_A(True)):
  v=make()
  if v['name'] not in args.only:continue
  name=v['name'];N=round(v['duration']*args.fps);fd=tmp/name;fd.mkdir();bx,by,bw,bh=v['box'];union=None
  for i in range(N):
   t=i/args.fps;a,dx,dy,sc=v['env'](t);f=v['frame'](t)
   cx,cy=f.w*SS/2,f.h*SS/2;im=xform(f.img,cx,cy,sc,0,dx*SS,dy*SS) if (sc!=1 or dx or dy) else f.img
   if a<1:im.putalpha(im.getchannel('A').point(lambda x:round(x*a)))
   frame=Image.new('RGBA',(W,H),(0,0,0,0));frame.paste(im.resize((bw,bh),Image.LANCZOS),(bx,by));frame.save(fd/f'{i:04d}.png',compress_level=1)
   bb=frame.getchannel('A').point(lambda x:255 if x>=128 else 0).getbbox()
   if bb:union=bb if union is None else (min(union[0],bb[0]),min(union[1],bb[1]),max(union[2],bb[2]),max(union[3],bb[3]))
  src=['-framerate',str(args.fps),'-i',str(fd/'%04d.png')]
  webm=args.out/f'follow-channel-{name}.webm'
  ffmpeg(*src,'-c:v','libvpx-vp9','-pix_fmt','yuva420p','-crf','24','-b:v','0','-auto-alt-ref','0',str(webm))
  if args.prores:ffmpeg(*src,'-c:v','prores_ks','-profile:v','4444','-pix_fmt','yuva444p10le','-vendor','apl0',str(args.out/f'follow-channel-{name}.mov'))
  cue=args.out/f'follow-channel-{name}-cues.wav';cm=write_wav(cue,cue_track(v['cues'],v['duration']))
  probe=json.loads(subprocess.run(['ffprobe','-v','error','-show_entries','stream=codec_name,width,height,r_frame_rate:stream_tags=alpha_mode:format=duration','-of','json',str(webm)],check=True,capture_output=True,text=True).stdout)
  st=probe['streams'][0];first,last=decoded_alpha(webm,0,tmp),decoded_alpha(webm,N-1,tmp)
  ent={'file':webm.name,'width':st['width'],'height':st['height'],'fps':args.fps,'frames':N,'duration_s':float(probe['format']['duration']),'codec':st['codec_name'],'alpha':st.get('tags',{}).get('alpha_mode')=='1',
   'prores_mov':f'follow-channel-{name}.mov' if args.prores else None,'cues':[{'t_s':round(a,3),'kind':b,'pitch':c} for a,b,c in v['cues']],'cue_wav':cue.name,'cue_loudness':cm,'focus':v['focus'],
   'solid_bbox_union':union,'bottom_clearance_to_caption_zone_px':950-union[3],'element_rect':v['rect'],'checks':{'first_frame_alpha':first,'last_frame_alpha':last,'clear_at_ends':first[1]==0 and last[1]==0,'above_safe_bottom':union[3]<=BOTTOM}}
  if args.source:
   cs,off=PLACEMENTS[name];prev=args.out/f'follow-channel-{name}-preview.mp4';d=args.clip
   fc=f'[0:v][1:v]overlay=eof_action=pass:format=auto,format=yuv420p[v];[0:a][2:a]amix=inputs=2:duration=first:normalize=0[a]'
   ffmpeg('-ss',str(cs),'-t',str(d),'-i',str(args.source),'-itsoffset',str(off),'-c:v','libvpx-vp9','-i',str(webm),'-itsoffset',str(off),'-i',str(cue),'-filter_complex',fc,'-map','[v]','-map','[a]',
    '-c:v','libx264','-crf','18','-r',str(args.fps),'-c:a','aac','-b:a','256k','-t',str(d),str(prev))
   ent['preview']={'file':prev.name,'source':args.source.name,'clip_start_s':cs,'overlay_start_in_clip_s':off,'overlay_start_in_source_s':round(cs+off,3),'sfx_muxed':True}
  manifest['variants'][name]=ent
  if not ent['alpha'] or not ent['checks']['clear_at_ends'] or not ent['checks']['above_safe_bottom']:parser.exit(1,f'Variant {name} checks failed: alpha={ent["alpha"]} {ent["checks"]} bbox={union}\n')
(args.out/'follow-channel.manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(f'Rendered {",".join(manifest["variants"])} at {args.fps} fps into {args.out}.')
