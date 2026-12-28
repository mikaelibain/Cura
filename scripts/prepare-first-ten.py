"""Crop user-supplied transparent sheets without regenerating their pixels.
Source rectangles are in sheet pixels; board geometry uses a uniform 735px width.
Overlapping sets retain their visible original pixels. No background removal is run.
"""
from pathlib import Path
from PIL import Image
import json, shutil, base64, html
ROOT=Path(__file__).resolve().parents[1]
UPLOAD=ROOT/'public/template-assets/first-ten/sheets'
ASSETS=ROOT/'public/template-assets/first-ten'
ASSETS.mkdir(parents=True,exist_ok=True)
SANS='CuraDM Sans, Arial, sans-serif'; SERIF='CuraSerif, Georgia, serif'; BODONI='CuraBodoni, serif'; HAND='CuraCaveat, cursive'; ITALIC='CuraPinkSerif, serif'
components=json.loads((ROOT/'scripts/first-ten-regions.json').read_text())
# Rectangles deliberately split touching products where they can be independently represented.
custom={
2:[('Dry brush',(17,54,114,157)),('Tree Hut Coconut Lime Shea Sugar Scrub',(154,81,258,153)),('Exfoliating gloves',(291,53,370,143)),('St Ives body scrub',(326,102,386,155)),('Body wash pump',(385,53,426,155)),('Dove body wash',(33,176,93,289)),('The Ordinary glycolic acid',(184,179,232,288)),('Nivea body lotion',(343,178,397,287)),('Bio-Oil',(15,333,43,406)),('Sol de Janeiro 68 mist',(43,314,70,406)),('Clarins body oil',(72,331,106,405)),('Body oil',(107,335,136,405)),('Razor',(177,326,212,405)),('Veet hair removal cream',(208,314,265,405)),('Exfoliating mitt',(302,314,367,401)),('Pink body brush',(369,314,433,364)),('Spa headband',(354,363,433,405)),('Jo Malone fragrance',(15,449,49,533)),('Miss Dior fragrance',(50,465,91,533)),('Red perfume',(91,483,113,533)),('Travel fragrance',(113,467,133,533)),('Pink fragrance mist',(173,425,210,534)),('Eos body mist',(210,426,250,534)),('Sol de Janeiro 40 mist',(250,453,278,534)),('YSL Libre fragrance',(321,443,385,533)),('Kayali fragrance',(385,466,418,533))],
3:[('tgin Argan Oil',(39,48,78,163)),('Mielle Rosemary Mint Oil',(86,56,127,165)),('African Pride pre-shampoo',(175,89,259,165)),('Mielle strengthening shampoo',(310,56,362,166)),('SheaMoisture strengthening shampoo',(362,56,413,166)),('Mielle conditioner',(32,191,84,292)),('tgin conditioner',(84,195,134,292)),('SheaMoisture hair masque',(172,217,263,292)),('Mielle detangling conditioner',(315,192,362,294)),('Cantu detangling cream',(362,191,409,292)),('SheaMoisture leave-in',(40,315,85,407)),('Camille Rose Curl Love',(90,316,125,406)),('Cantu curling cream',(157,343,220,407)),('tgin curl cream',(220,343,285,407)),('Wide-tooth comb',(313,324,353,408)),('Black satin bonnet',(353,324,431,408)),('Mielle curl mousse',(41,429,75,531)),('The Doux Mousse Def',(84,429,119,532)),('Eco Styler gel',(150,452,220,530)),('Curlsmith styling gel',(220,452,276,530)),('Mielle night-care oil',(306,428,352,529)),('Pink satin bonnet',(352,428,431,529))],
4:[('Oura ring',(59,118,147,192)),('Scalp device',(174,115,240,264)),('Microneedling roller',(250,129,291,268)),('Hairbrush',(317,94,394,300)),('Facial roller',(48,218,107,324)),('Gua-sha',(95,239,165,327)),('Medicube facial tool',(80,343,119,496)),('Styling wand set',(181,316,270,492)),('CurrentBody LED mask',(283,339,398,478))],
9:[('Amber earrings',(71,156,109,208)),('Gold ring',(77,210,108,238)),('Brown blouse',(151,139,257,247)),('Iced coffee',(288,159,348,235)),('Lavender scrunchie',(59,270,126,341)),('Green heels',(291,263,349,343)),('Olive suede tote',(47,370,139,461)),('Perfume',(179,385,229,452)),('Plaid scarf',(285,370,355,466))]
}
names={1:['Fino hair mask','Pink gua sha','Dry brush',"L’Occitane hand cream", "L’Occitane hand balm",'Pink facial device','Vitamasks lip mask','Pink lip treatment','Lemme Glow gummies','LED hairbrush','Deodorant','Heated foot mat','Pink satin bonnet','Pink eye patches','Hand cream','Eye-care set','Ice roller','Biodance sheet masks'],5:['mixsoon cleansing oil','haruharu cleansing oil','COSRX gel cleanser','Anua cleansing foam','COSRX exfoliating toner','Anua BHA toner','TIRTIR Milk Skin Toner','Laneige Cream Skin','SK-II essence','mixsoon Bean Essence','Torriden Dive In serum','COSRX Vitamin C serum','Sheet mask duo','Beauty of Joseon eye serum','Laneige lip mask','Etude SoonJung cream','ISOI Cica Cream','Round Lab sunscreen','Beauty of Joseon sunscreen'],6:['Floral mug','Fuzzy socks','Plush keychain set','Miss Dior perfume','If He Had Been With Me book','Leather headphone case','Knit top','Floral tote bag','Plaid scarf','Ballet flats','Instant camera','Silver earrings','Silver earrings','Gisou hair mask','Slippers','Sunglasses','Makeup bag','Compact mirror','Cardigan','Rhode lip treatment','Neom candle','Essie nail polish','Satin bonnet','Floral notebook','Wooden hairbrush'],7:['iRestore LED face mask','Scalp massager','Laneige lip mask','Eye patches','Body scrub','CryoGlow LED face mask','Silk bonnet','Silk pillowcase','Body oil','Glow drops','Neck and chest LED mask','Retinol','Body butter','Gua sha device','Dry brush','Dr Jart face mask','Face roller','Perfume'],8:['Phone case','Iced coffee','Emi Jay hair clip','Kérastase hair serum','Naturium lip balm','Brown shoulder bag'],10:['Iced matcha','Collagen eye patches','Silver headphones','Stanley tumbler','Rhode Glazing Milk','Gratitude journal','Silver gua sha']}
# Treat the pair of earrings as one product set, not two identical products.
custom[8]=[(names[8][i],components['8'][i]) for i in [0,1,2,4,5,3]]
custom[6]=[(names[6][i],b) for i,b in enumerate(components['6']) if i not in (11,12)]+[('Silver earrings',(238,253,308,299))]
meta={1:('Self Care Wishlist','Beauty','#ffffff'),2:('Body Care Routine','Beauty','#e8e8e2'),3:('My Type 4 Haircare','Beauty','#eeddbd'),4:('Beauty Investments','Beauty','#ffffff'),5:('Korean Skincare · My 10-Step Edit','Beauty','#ffffff'),6:('My Christmas Wishlist','Planning','#fffed7'),7:('Beauty Maxxing','Beauty','#eeede9'),8:('Coffee Girl','Fashion','#f4f4f0'),9:('My Autumn Moodboard','Fashion','#eeede5'),10:('Amazon Glow Essentials','Beauty','#f5f5f2')}
all_templates=[];manifest={}
for n in range(1,11):
 source=Image.open(UPLOAD/f'T{n}.png').convert('RGBA'); w,h=source.size; scale=735/w
 folder=ASSETS/f't{n}';folder.mkdir(exist_ok=True)
 sheetfolder=ASSETS/'sheets';sheetfolder.mkdir(exist_ok=True);
 if (UPLOAD/f'T{n}.png').resolve() != (sheetfolder/f'T{n}.png').resolve():shutil.copy(UPLOAD/f'T{n}.png',sheetfolder/f'T{n}.png')
 defs=custom.get(n) or list(zip(names[n],components[str(n)]));children=[];records=[]
 for idx,(label,box) in enumerate(defs):
  crop=source.crop(box)
  # Keep full components belonging to this product; discard neighboring objects
  # whose transparent bounding rectangles happen to overlap. For a deliberately
  # split touching component, the supplied region is the visible crop boundary.
  import numpy as np
  from scipy import ndimage as ndi
  fullalpha=np.array(source.getchannel('A'));fullmask=fullalpha>40
  fullLabels,_=ndi.label(ndi.binary_dilation(fullmask,iterations=2))
  local=fullLabels[box[1]:box[3],box[0]:box[2]]
  candidates=[]
  for componentId in np.unique(local):
   if not componentId:continue
   total=np.count_nonzero((fullLabels==componentId)&fullmask)
   inside=np.count_nonzero((local==componentId)&fullmask[box[1]:box[3],box[0]:box[2]])
   if total>=12 and inside/total>.8:candidates.append(componentId)
  if candidates:
   ca=np.array(crop.getchannel('A'));ca[~np.isin(local,candidates)]=0;crop.putalpha(Image.fromarray(ca))
  # Remove small disconnected neighboring fragments in the narrow overlap of bounding rectangles.
  import numpy as np
  from scipy import ndimage as ndi
  a=np.array(crop.getchannel('A'));labs,count=ndi.label(a>24)
  sizes=ndi.sum(a>24,labs,range(1,count+1));keep=[j+1 for j,s in enumerate(sizes) if s>=max(12,max(sizes,default=0)*.003)]
  a[~np.isin(labs,keep)]=0;crop.putalpha(Image.fromarray(a))
  tight=crop.getbbox()
  if not tight:raise ValueError((n,label))
  crop=crop.crop(tight);x,y=box[0]+tight[0],box[1]+tight[1]
  # Product images only: no image generation or transparency processing.
  file=f'product-{idx+1:02}.png';crop.save(folder/file)
  children.append(dict(id=f't{n}-product-{idx+1}',kind='placeholder',label=label,x=round(x*scale,3),y=round(y*scale,3),width=round(crop.width*scale,3),imageHeight=round(crop.height*scale,3),initialImageUrl=f'/template-assets/first-ten/t{n}/{file}'))
  records.append(dict(label=label,file=file,sourceRect=[x,y,crop.width,crop.height]))
 def txt(id,content,x,y,width,height,size,font=SANS,weight=400,style='normal',spacing=0,color='#111111',align='center'):
  children.append(dict(id=f't{n}-{id}',kind='text',content=content,x=x*scale,y=y*scale,width=width*scale,height=height*scale,fontSize=size*scale,fontFamily=font,fontWeight=weight,fontStyle=style,letterSpacing=spacing*scale,lineHeight=1.06,textAlign=align,color=color))
 deco=[]
 def decoration(id,x,y,width,height,svg):
  path=folder/f'{id}.svg';path.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}">{svg}</svg>')
  children.append(dict(id=f't{n}-{id}',kind='decoration',x=x*scale,y=y*scale,width=width*scale,height=height*scale,imageUrl=f'/template-assets/first-ten/t{n}/{id}.svg'))
 if n==1:
  txt('title','self care\nwishlist',70,256,202,84,38,SANS,500,spacing=-1.2)
 if n==2:
  # Keep the supplied sheet's separated products. Its four-row layout has more steps than the reference.
  txt('title','Body Care Routine',24,10,400,38,29,SANS,600,spacing=-.8)
  labels=[('Dry brushing',12,157,112),('Body scrub',146,157,120),('Exfoliate',289,157,137),('Body wash',16,289,95),('Glycolic acid',161,289,95),('Body lotion',322,289,96),('Body oil',12,408,127),('Hair removal',166,408,110),('Body tools',299,408,137),('Fragrance',10,535,128),('Body mist',166,535,116),('Perfume',310,535,120)]
  for i,(label,x,y,ww) in enumerate(labels):txt(f'step-{i}',label,x,y,ww,18,12,SANS,500)
  for i,(x,y) in enumerate([(114,165),(258,165),(114,218),(258,218),(119,485),(281,485)]):decoration(f'arrow-{i}',x,y,31,16,'<path d="M1 12 Q14 0 29 9 M22 2 L29 9 L21 14" fill="none" stroke="#222" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>')
 if n==3:
  txt('title','My type 4 haircare',25,0,397,50,41,HAND,700,color='#713000')
  groups=[('Oils',22,164,128),('Pre-poo',150,164,133),('Shampoo',294,164,139),('Conditioner',18,290,128),('Hair mask',146,290,140),('Detangle',296,290,138),('Leave-in',23,406,121),('Curl cream',147,406,143),('Tools',300,406,135),('Mousse',18,529,130),('Gel',151,529,139),('Night care',294,529,144)]
  for i,(label,x,y,ww) in enumerate(groups):txt(f'label-{i}',label,x,y,ww,24,23,HAND,600,color='#713000')
 if n==4:
  txt('title','BEAUTY',100,0,247,48,45,BODONI,400,spacing=-2)
  txt('subtitle','INVESTMENTS',45,42,357,42,42,BODONI,400,'italic',-2)
  txt('byline','M Y   B E A U T Y   E D I T',102,87,246,16,10,SANS,400)
  for i,(label,x,y,ww) in enumerate([('Oura ring',62,191,86),('Scalp device',166,264,85),('Hairbrush',315,302,88),('Facial roller',42,326,84),('Gua-sha',113,326,65),('Facial tool',66,498,76),('Styling wands',176,493,103),('LED mask',292,480,92)]):txt(f'label-{i}',label,x,y,ww,15,11,SERIF)
  txt('footer','A  C O L L E C T I O N  T O  M A K E  M Y  O W N',113,530,221,13,7.5,SANS)
  decoration('rule-left',53,539,64,1,'<path d="M0 .5 H64" stroke="#333" stroke-width=".7"/>')
  decoration('rule-right',330,539,64,1,'<path d="M0 .5 H64" stroke="#333" stroke-width=".7"/>')
 if n==5:
  txt('title','KOREAN SKINCARE\nMY 10-STEP EDIT',43,0,362,54,24,SANS,900,spacing=-.7)
  labels=['01 Oil cleanser','02 Water cleanser','03 Exfoliant','04 Toner','05 Essence','06 Serum','07 Sheet mask','08 Eye care','09 Moisturiser']
  for i,label in enumerate(labels):
   row,col=divmod(i,3);txt(f'step-{i}',label,9+col*147,[174,308,423][row],143,18,12,SANS,800,spacing=-.3)
  txt('sun','10 Sunscreen',159,528,123,17,12,SANS,800)
  txt('footer','Optional steps · edit to suit your routine',65,546,318,12,10,SANS)
 if n==6:
  txt('title','My Christmas Wishlist',50,8,347,34,24,SERIF,700,spacing=-.4)
  labels=['mug','fuzzy socks','plush keychain','perfume','book','headphone case','knit top','tote bag','scarf','ballet flats','earrings','camera','hair mask','slippers','sunglasses','makeup bag','compact mirror','cardigan','lip product','candle','nail polish','satin bonnet','notebook','hairbrush']
  for i,label in enumerate(labels):
   row,col=divmod(i,4);txt(f'label-{i}',label,13+col*108,443 if label=='lip product' else [130,230,310,380,454,537][row],108,17,10.5,SERIF)
  txt('heart','♡',211,548,24,10,12,SERIF)
 if n==7:
  txt('title','Beauty maxxing',56,268,244,50,37,BODONI,400,'italic',-2.6)
  txt('byline','WRITTEN BY THE MELAE',130,321,128,13,7,SANS)
  labels=[('LIP MASK',7,150,60),('IRESTORE LED FACE MASK',75,173,114),('EYE PATCHES',209,145,71),('SCALP MASSAGER',282,141,83),('BODY SCRUB',14,274,61),('SILK BONNET',75,280,72),('SILK PILLOWCASE',157,259,101),('CRYOGLOW LED FACE MASK',296,295,72),('BODY OIL',310,405,47),('GLOW DROPS',14,442,88),('NECK & CHEST RED LIGHT THERAPY MASK',93,478,133),('RETINOL',234,491,44),('BODY BUTTER',291,486,77),('GUA SHA DEVICE',15,546,90),('DRY BRUSH',95,613,62),('FACE MASK',164,622,90),('FACE ROLLER',273,640,64),('PERFUME',15,645,65)]
  for i,(label,x,y,ww) in enumerate(labels):txt(f'label-{i}',label,x,y,ww,9,4.5,'Arial, sans-serif',600,spacing=.6)
  txt('footer','@THEMELAE     SHOP THE EDIT ↓',86,663,199,9,6,'Arial, sans-serif',500,spacing=1)
 if n==8:
  txt('title','Coffee Girl',75,85,296,78,60,ITALIC,400,'italic',-3)
  for i,(x,y) in enumerate([(61,182),(212,305),(283,261),(120,352),(167,443),(321,422)]):txt(f'number-{i}',f'({i+1:02})',x,y,30,16,10,'Arial, sans-serif')
  txt('legend','(01) PHONE / (02) ICED COFFEE / (03) EMI JAY CLIP /\n(04) LIP BALM / (05) PURSE / (06) KERASTASE HAIR SERUM',88,483,276,23,7.1,'Arial, sans-serif',spacing=-.2)
 if n==9:
  txt('date','AUGUST 2026',42,36,73,16,6.5,'Arial, sans-serif',600,align='left')
  txt('edition','MOOD 001',333,36,52,16,6.5,'Arial, sans-serif',600,align='left')
  txt('title','MY AUTUMN\n. MOODBOARD .',163,294,83,25,9,'Arial, sans-serif',700,spacing=-.3)
  txt('footer','Fall Goals',130,548,106,24,17,HAND,400,spacing=1.2)
  txt('emoji','🍂♥',238,547,42,25,18,SERIF,color='#aa674b')
  decoration('grid',0,60,408,416,'<path d="M0 0 H408 M147 76 V416 M260 76 V416 M36 189 H372 M36 302 H372" fill="none" stroke="#343430" stroke-width=".7"/>')
 if n==10:
  txt('title','amazon glow\nessentials',139,260,191,59,32,BODONI,400,spacing=-1.6)
  txt('subtitle','I swear by',170,321,125,24,18,SANS,400,spacing=-1)
 title,category,bg=meta[n];W=735;H=round(h*scale,3)
 if n==2:
  # The routine reference is a tall 1152×2048 page; the supplied sheet is shorter.
  # Expand row spacing without stretching any of the replacement products.
  H=735*2048/1152
  for c in children:
   if c['id']=='t2-title':
    c['y']=20*scale
    continue
   yy=c['y']/scale
   offset=55 if yy<174 else 105 if yy<310 else 155 if yy<425 else 210
   c['y']+=offset*scale
 background=None
 if n in (3,6,9):
  # Texture contains no source pixels, text, or products.
  fill=f'<rect width="100%" height="100%" fill="{bg}"/>'
  if n==3:fill='<defs><radialGradient id="g"><stop stop-color="#f4e7cb"/><stop offset="1" stop-color="#e6cfa8"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>'
  if n==9:fill+='<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope=".055"/></feComponentTransfer></filter><rect width="100%" height="100%" filter="url(#grain)" opacity=".3"/>'
  (folder/'background.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">{fill}</svg>');background=f'/template-assets/first-ten/t{n}/background.svg'
 presentation=dict(templateId='beauty' if category=='Beauty' else 'moodboard',layoutPreset='freeform',backgroundPreset='white',customBackgroundColor=bg,patternPreset='none',layeredTemplate=True,hasAuthoredTitle=True,defaultItemPresentation=dict(preset='minimal',imageFit='contain',showName=False,showPrice=False,showBrand=False,showSource=False,showAvailability=False))
 if background:presentation.update(backgroundImage=background,backgroundImageFit='cover',backgroundImagePosition='center')
 template=dict(id=f't{n}-'+['self-care-wishlist','body-care-routine','type-4-haircare','beauty-investments','korean-skincare','christmas-wishlist','beauty-maxxing','coffee-girl','autumn-moodboard','amazon-glow'][n-1],name=title,category=category,description=f'T{n} · Editable text and individually placed transparent product cutouts.',tags=[f'T{n}','reference','layered'],preview=dict(accent=bg,imageUrl=f'/template-assets/first-ten/t{n}/preview.svg'),bounds=dict(width=W,height=H),boards=[dict(id=f't{n}-board',title=title,x=0,y=0,width=W,height=H,presentation=presentation,styleOverrides=dict(borderStyle='none',corners='square'),children=children)])
 all_templates.append(template);manifest[f'T{n}']=dict(source=f'sheets/T{n}.png',size=[w,h],products=records,fontMatches=sorted(set(c.get('fontFamily','') for c in children if c['kind']=='text')))
 # True preview of reconstructed layers, not a flattened source reference.
 fontcss=''
 def previewfont(path):
  from fontTools.ttLib import TTFont
  from fontTools import subset
  from io import BytesIO
  font=TTFont(path);options=subset.Options()
  sub=subset.Subsetter(options=options);sub.populate(text=''.join(c.get('content','') for c in children));sub.subset(font)
  font.flavor=None;stream=BytesIO();font.save(stream);return base64.b64encode(stream.getvalue()).decode()
 for fam,file,style,weight in [('CuraDM Sans','DMSans.ttf','normal','100 1000'),('CuraBodoni','BodoniModa.ttf','normal','400 900'),('CuraBodoni','BodoniModa-Italic.ttf','italic','400 900'),('CuraCaveat','Caveat.ttf','normal','400 700'),('CuraSerif','CuraSerif.ttf','normal','400'),('CuraSerif','CuraSerif-Bold.ttf','normal','700'),('CuraPinkSerif','../../pink-girl/LiberationSerif-Italic.ttf','italic','400')]:
  p=ASSETS/'fonts'/file
  if p.exists() and any(fam in c.get('fontFamily','') for c in children):fontcss+=f'@font-face{{font-family:"{fam}";src:url(data:font/ttf;base64,{previewfont(p)});font-style:{style};font-weight:{weight};}}'
 svg=[f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 {W} {H}"><style>{fontcss}</style><rect width="100%" height="100%" fill="{bg}"/>']
 if background:svg.append(f'<image width="{W}" height="{H}" href="data:image/svg+xml;base64,{base64.b64encode((folder/"background.svg").read_bytes()).decode()}"/>')
 for child in children:
  kind=child['kind'];x,y,ww=child['x'],child['y'],child['width'];hh=child.get('height',child.get('imageHeight'))
  if kind in ('placeholder','decoration'):
   path=ROOT/'public'/child.get('initialImageUrl',child.get('imageUrl')).lstrip('/');mime='image/png' if path.suffix=='.png' else 'image/svg+xml'
   svg.append(f'<image x="{x}" y="{y}" width="{ww}" height="{hh}" href="data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"/>')
  else:
   lines=child['content'].split('\n');size=child['fontSize'];lh=size*child['lineHeight'];align=child['textAlign'];xx=x+ww/2 if align=='center' else x;anchor='middle' if align=='center' else 'start';sy=y+hh/2-(len(lines)-1)*lh/2+size*.32
   svg.append(f'<text text-anchor="{anchor}" font-family="{html.escape(child["fontFamily"],quote=True)}" font-size="{size}" font-weight="{child["fontWeight"]}" font-style="{child["fontStyle"]}" letter-spacing="{child["letterSpacing"]}" fill="{child["color"]}">')
   for lineindex,line in enumerate(lines):svg.append(f'<tspan x="{xx}" y="{sy+lineindex*lh}">{html.escape(line)}</tspan>')
   svg.append('</text>')
 svg.append('</svg>');(folder/'preview.svg').write_text(''.join(svg))
(ROOT/'src/firstTenTemplates.json').write_text(json.dumps(all_templates,indent=2)+'\n')
(ASSETS/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('Created',sum(len(x['products']) for x in manifest.values()),'product cutouts for 10 templates')
