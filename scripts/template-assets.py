"""Shared rendering helpers for Cura's transparent-sheet template imports."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageChops
from scipy import ndimage as ndi
from fontTools.ttLib import TTFont
from fontTools import subset
from io import BytesIO
import numpy as np, base64, html
ROOT=Path(__file__).resolve().parents[1]

def isolate(source, rect, polygon=None):
    left,top,right,bottom=rect
    crop=source.crop(rect)
    fullalpha=np.array(source.getchannel('A')); foreground=fullalpha>40
    labels,_=ndi.label(ndi.binary_dilation(foreground,iterations=2))
    local=labels[top:bottom,left:right]; candidates=[]
    for label in np.unique(local):
        if not label:continue
        total=np.count_nonzero((labels==label)&foreground)
        inside=np.count_nonzero((local==label)&foreground[top:bottom,left:right])
        if total>=12 and inside/total>.8:candidates.append(label)
    if candidates and not polygon:
        alpha=np.array(crop.getchannel('A'));alpha[~np.isin(local,candidates)]=0;crop.putalpha(Image.fromarray(alpha))
    if polygon:
        mask=Image.new('L',source.size,0);ImageDraw.Draw(mask).polygon(polygon,fill=255)
        crop.putalpha(ImageChops.multiply(crop.getchannel('A'),mask.crop(rect)))
    alpha=np.array(crop.getchannel('A'));lab,num=ndi.label(alpha>24)
    sizes=ndi.sum(alpha>24,lab,range(1,num+1)); keep=[j+1 for j,s in enumerate(sizes) if s>=max(9,max(sizes,default=0)*.002)]
    alpha[~np.isin(lab,keep)]=0;crop.putalpha(Image.fromarray(alpha))
    tight=crop.getbbox()
    if not tight:raise ValueError(f'Empty crop: {rect}')
    crop=crop.crop(tight);arr=np.array(crop);arr[arr[:,:,3]==0]=0;crop=Image.fromarray(arr)
    return crop,[left+tight[0],top+tight[1],crop.width,crop.height]

def image_tag(url,x,y,width,height,rotation=0):
    path=ROOT/'public'/url.lstrip('/');mime='image/png' if path.suffix=='.png' else 'image/svg+xml'
    return f'<image x="{x}" y="{y}" width="{width}" height="{height}" transform="rotate({rotation} {x+width/2} {y+height/2})" href="data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"/>'

def render_preview(template,path):
    board=template['boards'][0];children=board['children'];W,H=board['width'],board['height'];presentation=board['presentation']
    fonts=ROOT/'public/template-assets/first-ten/fonts'
    choices=[('CuraDM Sans',fonts/'DMSans.ttf','normal','100 1000'),('CuraBodoni',fonts/'BodoniModa.ttf','normal','400 900'),('CuraBodoni',fonts/'BodoniModa-Italic.ttf','italic','400 900'),('CuraCaveat',fonts/'Caveat.ttf','normal','400 700'),('CuraSerif',fonts/'CuraSerif.ttf','normal','400'),('CuraSerif',fonts/'CuraSerif-Bold.ttf','normal','700'),('CuraPinkSerif',ROOT/'public/template-assets/pink-girl/LiberationSerif-Italic.ttf','italic','400'),('CuraAllura',ROOT/'public/template-assets/next-ten/fonts/Allura-Regular.ttf','normal','400')]
    css='';text=''.join(c.get('content','') for c in children)
    for family,file,style,weight in choices:
        if not any(family in c.get('fontFamily','') for c in children):continue
        font=TTFont(file);options=subset.Options();options.drop_tables+=['FFTM'];sub=subset.Subsetter(options=options);sub.populate(text=text);sub.subset(font);out=BytesIO();font.save(out)
        css+=f'@font-face{{font-family:"{family}";src:url(data:font/ttf;base64,{base64.b64encode(out.getvalue()).decode()});font-style:{style};font-weight:{weight};}}'
    svg=[f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}"><style>{css}</style><rect width="100%" height="100%" fill="{presentation["customBackgroundColor"]}"/>']
    if presentation.get('backgroundImage'):svg.append(image_tag(presentation['backgroundImage'],0,0,W,H))
    # Decorations are created before products; text always follows the source cutouts.
    for c in sorted(children,key=lambda c: 0 if c['kind']=='decoration' else 1 if c['kind']=='placeholder' else 2):
        x,y,w,h=c['x'],c['y'],c['width'],c.get('height',c.get('imageHeight'));rotation=c.get('rotation',0)
        if c['kind'] in ('placeholder','decoration'):svg.append(image_tag(c.get('initialImageUrl',c.get('imageUrl')),x,y,w,h,rotation));continue
        svg.append(f'<g transform="rotate({rotation} {x+w/2} {y+h/2})">')
        if c.get('textFrame'):
            frame=c['textFrame']; fill=c.get('textFrameFill','none');radius=0 if frame=='rectangle' else h/2 if frame=='pill' else min(h/2,20)
            svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}" stroke="{c["color"] if frame!="bubble" else fill}" stroke-width="1.3"/>')
            if frame=='bubble':svg.append(f'<path d="M{x+w-10} {y+h-14} L{x+w+4} {y+h+2} L{x+w-18} {y+h-2} Z" fill="{fill}"/>')
        size=c['fontSize'];lh=size*c.get('lineHeight',1.06);lines=c['content'].split('\n');align=c.get('textAlign','center');xx=x+w/2 if align=='center' else x;anchor='middle' if align=='center' else 'start';sy=y+h/2-(len(lines)-1)*lh/2+size*.32
        if c.get('textCurve')=='arch':svg.append(f'<defs><path id="curve-{c["id"]}" d="M{x} {y+h*.8} Q{x+w/2} {y-h*.45} {x+w} {y+h*.8}"/></defs>')
        svg.append(f'<text text-anchor="{anchor}" font-family="{html.escape(c["fontFamily"],quote=True)}" font-size="{size}" font-weight="{c.get("fontWeight",400)}" font-style="{c.get("fontStyle","normal")}" letter-spacing="{c.get("letterSpacing",0)}" fill="{c["color"]}">')
        if c.get('textCurve')=='arch':
            svg.append(f'<textPath href="#curve-{c["id"]}" startOffset="50%">{html.escape(c["content"])}</textPath>')
        else:
            for i,line in enumerate(lines):svg.append(f'<tspan x="{xx}" y="{sy+i*lh}">{html.escape(line)}</tspan>')
        svg.append('</text></g>')
    svg.append('</svg>');path.write_text(''.join(svg))
