"""Rebuild T23–T38 and T48 as product cutouts, live text and drawn backgrounds.
Coordinates are measured in each supplied sheet's pixels. Original image angles
are baked into those transparent pixels: rotation=0 avoids rotating them twice.
"""
from pathlib import Path
from PIL import Image
import json, importlib.util, shutil, os
spec=importlib.util.spec_from_file_location('template_assets',Path(__file__).with_name('template-assets.py'));u=importlib.util.module_from_spec(spec);spec.loader.exec_module(u)
ROOT=u.ROOT;A=ROOT/'public/template-assets/third-batch';S=A/'sheets';S.mkdir(parents=True,exist_ok=True)
INPUT=Path(os.environ.get('CURA_TEMPLATE_INPUT_DIR', str(ROOT/'template-input')))
REG=json.loads((Path(__file__).with_name('third-batch-regions.json')).read_text())
SANS='CuraDM Sans, Arial, sans-serif';SERIF='CuraSerif, Georgia, serif';BODONI='CuraBodoni, serif';HAND='CuraCaveat, cursive';SCRIPT='CuraAllura, cursive';ITALIC='CuraPinkSerif, Georgia, serif'
ns=list(range(23,33))+[48]+list(range(33,39));templates=[];manifest={}
meta={23:('Beauty Under the Tree','Beauty','#faf8f2'),24:('Christmas Gift Ideas','Home','#f9f8f3'),25:('Choose Your Cart','Beauty','#f8f4e9'),26:('Corporate Gift Guide','Planning','#fff7ff'),27:('Elegant Vision · Black','Fashion','#ffffff'),28:('The Monochrome Wardrobe','Fashion','#ffffff'),29:('Holiday Gift Guide','Home','#f5f2eb'),30:('Her Weekend · Her Outfit','Fashion','#f3f0e8'),31:('Curated Objects','Home','#fcffcf'),32:("What’s in Our Bag?",'Fashion','#dfdcc9'),33:('Weekend Plans','Lifestyle','#f7f6ef'),34:('Spring Bag Essentials','Fashion','#efeee9'),35:('The Beauty Edit','Beauty','#ffffff'),36:('The Clean Girl Minimalist','Beauty','#fff7ff'),37:('The Content Creator','Beauty','#faf0df'),38:('Gift Guides · The Cool Girl','Fashion','#6e3048'),48:('Glowing This Fall','Lifestyle','#e9e9e9')}
# Map the editorial lifestyle references into Cura's existing categories.
meta[33]=(meta[33][0],'Layouts',meta[33][2]);meta[48]=(meta[48][0],'Beauty',meta[48][2])
names={24:['Leopard-print sewing machine','Cowboy boot lighter case','Ash & Smoke coffee-table book','Sleek black work bag','BURGA travel mug','Vintage pill box','Coffee machine'],26:['Business card holder','Character mug','Coffee tumbler','Vintage watch','Hand cream','Blue-light glasses','Leather planner','Fountain pen set','Tote organizer','Succulent plant'],27:['Floral lace dress','Floral draped dress','Embellished mini dress','Rose appliqué dress','Asymmetric lace dress','Gold beaded dress'],28:['Layered button-up shirt','Ruffled button-up blouse','Ruffled cardigan','Lace insert cardigan','V-neck long-sleeve top','Cold-shoulder knit','Ribbed henley top','Fitted denim shirt','Side-tie wrap top'],29:['Scented candle','Water bottle','Pill organizer','Canvas makeup bag','Ceramic mug','Beaded necklace','Lip liner','Fascia massager','Suede handbag'],30:['Coffee','Weekend outfit','Croissant','Open journal','Lip balm','Magazine stack','Dream perfume'],31:["Wally’s glass",'Spaceship lamp','Striped towel','Space shuttle cup','New York mug','Acrylic diary','Animal-print tablecloth','Tropical opener','Ikebukuro mug','Piranha plate','Postmodern lamp'],32:['Hair clip','Sunglasses','Hand sanitizer','Red agate necklace','Seasonal bag','Lip gloss','Phone and beaded charm'],33:['Headphones','Sunglasses and camera','Water bottle','Mindful notebooks','Pocket mirror','Sun visor','Breezy bike ride'],34:['Claw clip','Journal','Wallet','Stacking blush palette','Digital camera','Earphones','Mini perfume','Sunglasses','Lip balm','Yellow shoulder bag','Mints','Snack bar','Mini mascara','Pink phone','Keys'],35:['Dior Solar self-tanning drops','Parfums de Marly fragrance','Baccarat Rouge hand cream','Teardrop complexion brush'],36:['Gold hoop earrings','Lip gloss set','Claw clip set','Room spray','Zip pouch','Reusable eye patches','Roll-on perfume','Silk scrunchies','Water bottle','Bodycare set'],37:['Rhode lip tint','Salt & Stone lotion','LED face mask','Cashmere Skin mist','Rhode blush','Polka-dot claw clip','Medicube cleanser','Reusable eye patches','Summer Fridays lip balm','Rhode skincare','Ouai hair mask'],38:['Suede tote','Digital camera','Hand cream','Striped phone case','Incense set','Chocolate tumbler','Striped pyjamas','Silk sleep mask','Fragrance','Lip treatment','Olive claw clip'],48:['Golden latte','Orange yoga mat','Cosy socks','Biotherm moisturizer','Mini pumpkin','Steel gua sha','Candle','Golden skincare swatch','Breakfast bowl','Headphones','Autumn leaf','Orange dumbbells']}
def rects(n):return REG[str(n)]
def picks(n,idx):return [rects(n)[i] for i in idx]
def make(n):
 source=Image.open(S/f'T{n}.png').convert('RGBA');w,h=source.size;s=735/w;folder=A/f't{n}';folder.mkdir(exist_ok=True);children=[];records=[]
 def txt(key,content,x,y,ww,hh,size,font=SANS,weight=400,style='normal',spacing=0,color='#161613',align='center',rotation=0,frame=None,fill=None,line=1.06,curve=None):
  children.append(dict(id=f't{n}-{key}',kind='text',content=content,x=x*s,y=y*s,width=ww*s,height=hh*s,fontSize=size*s,fontFamily=font,fontWeight=weight,fontStyle=style,letterSpacing=spacing*s,lineHeight=line,textAlign=align,color=color,rotation=rotation,zIndex=3,**({'textFrame':frame} if frame else {}),**({'textFrameFill':fill} if fill else {}),**({'textCurve':curve} if curve else {})))
 def deco(key,x,y,ww,hh,body,rotation=0):
  file=f'{key}.svg';(folder/file).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {ww} {hh}">{body}</svg>');children.insert(0,dict(id=f't{n}-{key}',kind='decoration',x=x*s,y=y*s,width=ww*s,height=hh*s,imageUrl=f'/template-assets/third-batch/t{n}/{file}',rotation=rotation))
 def arrow(key,x,y,ww=20,hh=21,rotation=0):deco(key,x,y,ww,hh,f'<path d="M3 2 Q1 {hh*.7} {ww-4} {hh-5} M{ww-12} {hh-5} L{ww-4} {hh-5} L{ww-7} {hh-12}" fill="none" stroke="#33312c" stroke-width=".8" stroke-linecap="round"/>',rotation)
 def product(label,rect,poly=None,key=None):
  crop,pos=u.isolate(source,rect,poly);x,y,cw,ch=pos;i=len(records)+1;file=f'product-{i:02}.png';crop.save(folder/file)
  children.append(dict(id=f't{n}-product-{i}',kind='placeholder',label=label,x=x*s,y=y*s,width=cw*s,imageHeight=ch*s,rotation=0,initialImageUrl=f'/template-assets/third-batch/t{n}/{file}'))
  records.append(dict(label=label,file=file,sourceRect=pos,sourceRotation='preserved in supplied pixels',rotation=0,**({'silhouettePolygon':poly} if poly else {})))
 if n==23:
  # A separate photographic tree is decorative; cosmetics are replaceable layers.
  clean=folder/'tree-clean.png'
  if clean.exists():children.append(dict(id='t23-tree',kind='decoration',x=89*s,y=88*s,width=260*s,height=421*s,imageUrl='/template-assets/third-batch/t23/tree-clean.png'))
  else:
   crop=source.crop((89,88,349,509));crop.save(folder/'tree-reference.png');children.append(dict(id='t23-tree',kind='decoration',x=89*s,y=88*s,width=260*s,height=421*s,imageUrl='/template-assets/third-batch/t23/tree-reference.png'))
  products=[('Chanel N°5 perfume',(164,144,212,219),[(172,144),(202,144),(204,160),(211,166),(211,218),(165,218),(164,169),(175,161)]),('Dior lip glow duo',(237,169,284,248),[(250,170),(262,169),(264,184),(279,185),(284,192),(273,242),(265,248),(237,247),(241,212),(246,185)]),('Rose-gold lipstick',(146,226,194,303),[(182,227),(191,229),(192,247),(187,300),(172,302),(170,287),(158,301),(146,295),(147,283),(162,276),(174,273),(176,241)]),('Laneige lip sleeping mask',(203,286,252,337),[(207,287),(248,287),(252,294),(251,330),(244,337),(209,335),(204,328),(203,294)]),('L’Occitane hand cream',(132,322,179,416),[(154,323),(169,324),(169,335),(179,340),(169,415),(132,411),(144,356),(149,337)]),('Sol de Janeiro body cream',(252,331,322,392),[(258,332),(319,332),(322,357),(315,379),(305,388),(276,391),(261,384),(255,369),(252,340)]),('Rare Beauty lip oil',(196,373,250,450),[(209,374),(219,375),(227,384),(226,402),(236,402),(234,387),(238,383),(243,385),(243,423),(249,424),(249,446),(227,447),(224,450),(197,449),(196,390),(202,386)])]
  for p in products:product(*p)
  txt('title','Beauty under the tree',44,24,360,43,30,BODONI,color='#23412d',spacing=-.7)
  txt('footer','THE FESTIVE BEAUTY EDIT',87,525,275,17,8,SANS,500,spacing=1.5,color='#31563b')
 elif n==25:
  product('Purito bamboo panthenol cream',(104,176,195,318),[(105,193),(159,177),(194,308),(180,316),(165,309)])
  product('Tocobo lip oil',rects(n)[2]);product('Beauty of Joseon matte sun stick',rects(n)[1])
  product('Benton scalp brush',(78,306,205,394),[(78,350),(86,332),(113,321),(133,318),(152,308),(171,307),(187,319),(204,344),(194,348),(184,333),(171,331),(165,339),(169,362),(161,367),(151,349),(146,341),(137,343),(136,354),(145,376),(136,382),(124,358),(118,357),(113,365),(120,384),(113,390),(100,372),(94,373),(97,387),(90,393),(81,385)])
  product('Abib overnight mask',(185,342,282,395),[(191,343),(278,343),(281,394),(186,394),(185,351)])
  product('Aromatica hair oil',(307,289,377,395),[(356,290),(375,296),(372,313),(367,316),(363,337),(364,345),(351,391),(339,395),(307,382),(314,357),(322,348),(334,338),(345,315),(349,314)])
  lines=['<path d="M76 396 Q225 391 373 396 L337 505 H111 Z" fill="none" stroke="#9b9c99" stroke-width="2"/>','<path d="M78 398 H372 M111 505 H338" stroke="#b1b1aa" stroke-width="2.5"/>']
  for yy in [415,438,461,484]:lines.append(f'<path d="M{80+(yy-398)*.29} {yy} H{372-(yy-398)*.3}" stroke="#adaea8" stroke-width="1"/>')
  for xx in range(87,369,13):lines.append(f'<path d="M{xx} 397 L{112+(xx-87)*.79} 505" stroke="#aaa9a2" stroke-width="1"/>')
  deco('basket',0,0,w,h,''.join(lines));txt('title','CHOOSE YOUR CART',31,48,386,43,31,SERIF,spacing=-1)
  txt('intro','FOUR CARTS\nPICK THE ONE',150,100,148,33,11,SANS,600,line=1.25);txt('subline','that looks like your next two weeks.',113,133,221,17,10,ITALIC,style='italic')
  for i,(label,x,y,ww,rot) in enumerate([('Purito Mighty Bamboo\nPanthenol Cream',24,154,100,0),('Tocobo Juicy Berry\nLip Oil',204,173,101,0),('BOJ Matte Sun Stick\nMugwort + Camelia',330,158,105,0),('Benton Scalp\nBrush Massager',31,279,99,0),('Aromatica Ritual Hair Oil\nLavender + Patchouli',329,251,108,0)]):txt(f'label-{i}',label,x,y,ww,26,9,HAND,rotation=rot)
  for i,(x,y,r) in enumerate([(112,171,-30),(248,192,35),(343,180,35),(111,297,-10),(358,271,0)]):arrow(f'arrow-{i}',x,y,20,18,r)
  txt('brand','YOUR BEAUTY EDIT',145,529,158,18,11,SANS,400,spacing=1,color='#bc8261')
 else:
  rr=rects(n)
  if n==26:rr=picks(n,[0,1,2,3,4,5,6])+[[162,370,264,483]]+picks(n,[9,10])
  if n==27:rr=picks(n,[1,0,2,3,4,5])
  if n==28:rr=picks(n,[0,2,1,5,4,3,6,7,8])
  if n==29:rr=picks(n,[2,1])+[[294,161,399,263]]+picks(n,[5,6,4,7,8,9])
  if n==31:rr=picks(n,[0,1,2,3,4,5,7,8,9])+[[242,273,351,395],[285,321,447,547]]
  if n==33:rr=picks(n,[2,4,5])+[[28,217,124,354]]+picks(n,[15,18])+[[269,310,406,526]]
  if n==34:rr=picks(n,[1,0,4,3,2,7,9,11,13,6,5,8,10])+[[326,416,374,509],[371,453,431,509]]
  if n==35:rr=picks(n,[2,0,3,4])
  if n==36:rr=[[165,422,268,481]]+picks(n,[2,4,9,10,0,1,5,3,6])
  if n==37:rr=picks(n,[1,2,0,3,4,5,6])+[[161,352,245,438]]+picks(n,[7,9,11])
  for i,(label,r) in enumerate(zip(names[n],rr)):
   poly=None
   if n==31 and i==9:poly=[(249,278),(286,273),(323,284),(347,309),(340,328),(319,340),(299,354),(290,368),(284,385),(259,378),(245,354),(242,317)]
   if n==31 and i==10:poly=[(384,321),(401,327),(407,338),(400,350),(400,377),(404,401),(409,443),(409,486),(441,516),(447,524),(447,545),(373,545),(346,539),(346,520),(365,506),(387,499),(392,446),(387,424),(363,424),(307,404),(285,384),(289,370),(315,353),(347,343),(364,335)]
   if n==33 and i==6:poly=[(328,310),(369,310),(387,344),(389,387),(406,434),(405,480),(355,480),(355,526),(269,526),(269,412),(301,384),(311,346)]
   product(label,r,poly)
 if n==24:
  # The source headline follows a broad arch; live text retains the same bounds.
  txt('title','christmas gift ideas',15,28,345,67,36,SERIF,spacing=-1,color='#216326',rotation=-1,curve='arch')
  labels=[('a sewing\nmachine',149,199,100,29),('A lighter\ncase',269,307,79,27),('Ash & Smoke\ncoffee-table\nbook',44,309,87,39),('Sleek black\nwork bag',135,390,107,29),('BURGA\ntravel mug',267,499,78,27),('Vintage\npill box',43,491,92,29),('A new coffee machine',107,584,173,21)]
  for i,(v,x,y,ww,hh) in enumerate(labels):txt(f'label-{i}',v,x,y,ww,hh,10.8,SANS,line=1.08)
 if n==26:
  txt('part','PART 4',35,39,65,13,7,SERIF,700);txt('intro','GIFT GUIDE FOR THE GIRLS',147,39,151,13,7,SERIF,700);txt('edit','THE WORK EDIT',344,39,76,13,7,SERIF,700)
  txt('title','the corporate\ngirl boss',35,69,363,108,47,SANS,1000,spacing=-2,line=.94)
  # Product order: card holder, mug, tumbler, watch, cream, glasses, planner, pen, organizer, plant.
  for i,(num,x,y) in enumerate([(7,293,163),(8,23,148),(5,145,203),(1,247,243),(9,23,321),(2,122,290),(6,309,369),(4,140,390),(3,16,429),(10,306,511)]):txt(f'number-{i}',f'({num:02})',x,y,24,16,8.5,SANS)
  txt('legend-left','1. Vintage Watch\n2. Blue-light Glasses\n3. Tote Organizer\n4. Fountain Pen Set\n5. Coffee Tumbler',123,493,92,63,9,SERIF,align='left',line=1.12)
  txt('legend-right','6. Leather Planner\n7. Business Card Holder\n8. Character Mug\n9. Hand Cream\n10. Succulent Plant',222,493,105,63,9,SERIF,align='left',line=1.12)
 if n==27:
  navy='#10183c';deco('rules',0,0,w,h,'<path d="M0 45 H447 M0 529 H447 M112 9 V36" fill="none" stroke="#1c2345" stroke-width=".6"/>')
  txt('brand','Elegant Vision',17,12,87,22,12,SERIF,color=navy);txt('category','Fashion & Beauty',122,12,143,22,10.5,SERIF,color=navy)
  txt('title','Black',178,49,108,27,29,SCRIPT,color=navy)
  for i,(label,x,y) in enumerate([('Floral lace',21,282),('Floral drape',159,282),('Embellished',297,283),('Rose appliqué',20,505),('Asymmetric lace',157,505),('Gold beading',296,505)]):txt(f'label-{i}',label,x,y,132,24,17,SCRIPT,color=navy)
  txt('footer','Where your vision becomes your elegance',59,532,333,24,17,SCRIPT,color=navy)
 if n==28:
  for i,(label,x,y,hh) in enumerate([('Long-sleeve\nbutton-up shirt',0,170,42),('ruffled button-up\nblouse',145,170,42),('ruffled cardigan',290,170,35),('lace insert cardigan',0,362,31),('V-neck\nlong-sleeve top',145,369,33),('cold shoulder\nknit',290,365,37),('ribbed henley top',0,555,22),('fitted denim shirt',145,553,24),('side-tie wrap top',290,553,24)]):txt(f'label-{i}',label,x,y,143,hh,18,ITALIC,style='italic',spacing=-.6)
 if n==29:
  txt('title','Holiday\nGift Guide',44,43,204,87,43,SANS,700,spacing=-2,align='left',line=.92)
  txt('legend','(01) SCENTED CANDLE\n(02) FUNKY WATER BOTTLE\n(03) PILL ORGANIZER\n(04) CANVAS MAKEUP BAG\n(05) CERAMIC MUG\n(06) BEADED NECKLACE\n(07) LIP LINER\n(08) FASCIA MASSAGER\n(09) SUEDE HANDBAG',249,48,176,86,8.2,'monospace',align='left',line=1.12)
  grid=[]
  for r in range(3):
   for c in range(3):
    x=45+c*122;y=162+r*111;grid.append(f'<rect x="{x}" y="{y}" width="113" height="100" fill="none" stroke="#353530" stroke-width=".6"/>');txt(f'number-{r*3+c}',f'({r*3+c+1:02})',x+6,y+6,26,12,8,'monospace',align='left')
  deco('grid',0,0,w,h,''.join(grid))
 if n==30:
  deco('divider',223,44,1,437,'<path d="M.5 0 V437" stroke="#242421" stroke-width=".7"/>')
  txt('left-title','her weekend',42,59,141,27,16,SERIF,spacing=-.8);txt('right-title','her outfit',264,59,141,27,16,SERIF,spacing=-.8);txt('footer','@yourweekendedit',159,492,131,15,8,SERIF)
 if n==31:
  # Ruled yellow stationery and the lime sidebar are redrawn vector geometry.
  bg=['<rect width="447" height="559" fill="#fcffcf"/><rect x="367" width="80" height="559" fill="#b4ff4f"/>']
  for yy in range(42,546,15):bg.append(f'<path d="M24 {yy} H345" stroke="#c1ce74" stroke-width=".45"/>')
  (folder/'background.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="447" height="559">'+''.join(bg)+'</svg>')
  txt('date','05.10 13:00–',294,24,49,13,6.8,SANS,color='#d73c27',frame='rectangle')
  txt('title','ponda',265,186,91,33,31,SANS,800,spacing=-2,color='#e51916');txt('subtitle','selling curated goods online…',267,216,91,10,5.8,SANS,color='#cf241d')
  labels=[("Wally’s Glass",375,17,67,13,0),('Spaceship Lamp',15,249,109,13,0),('Mexican vibe towel',277,53,84,14,20),('Space Shuttle Cup',372,189,73,13,0),('New York Mug',126,265,103,13,0),('Acrylic Diary',16,385,98,13,0),('Animal tablecloth',130,387,105,13,0),('Tropical Opener',130,524,104,13,0),('Ikebukuro mug',17,524,111,13,0),('Piranha Mummy',231,387,114,13,0),('postmodern vibe lamp',394,455,85,12,69)]
  for i,(v,x,y,ww,hh,r) in enumerate(labels):txt(f'label-{i}',v,x,y,ww,hh,7,SANS,color='#da231b',align='left',rotation=r)
  txt('ribbon-top','A strangely shaped table lamp like a spaceship',29,21,269,17,8,SANS,spacing=.9,color='#dc3428',rotation=-9)
  txt('ribbon-middle','Good things in stock: mugs, lamps and everyday curiosities.',106,142,239,16,7.5,SANS,spacing=.7,color='#dc3428',rotation=12)
  txt('footer','Good things coming soon! >>> your curated edit',20,542,328,13,8,SANS,spacing=.7,color='#d92a24',align='left')
 if n==32:
  txt('title','WHAT’S IN\nOUR BAG?',44,43,214,75,36,SERIF,align='left',spacing=-.7,line=1.02)
  labels=[('hair clip',302,72,77,19,4),('sunglasses',121,151,83,16,-9),('hand sanitizer',174,206,106,18,-90),('red agate necklace',305,170,116,19,11),('seasonal bag',-13,442,109,20,-80),('lip gloss',270,349,76,18,90),('color pop phone charm',346,400,143,20,90)]
  for i,(v,x,y,ww,hh,r) in enumerate(labels):txt(f'label-{i}',v,x,y,ww,hh,13,SERIF,rotation=r)
 if n==33:
  txt('title','weekend',143,207,159,37,31,SERIF,spacing=-1.5);txt('subtitle','plans…',167,244,106,42,34,ITALIC,style='italic',spacing=-1)
  txt('intro','nothing on but we’re busy.',125,299,204,24,13,SERIF,color='#8c897e')
  txt('headphone-label','feel\ngood playlists',27,173,108,30,13,SANS,color='#8c897e',align='left',line=1.05)
  txt('sunglasses-label','never leaving\nwithout…',155,62,112,36,13,SANS,color='#8c897e',align='left')
  txt('water-label','water\nbreaks',337,264,70,36,13,SANS,color='#8c897e')
  txt('notebook-label','mindful\npages',48,357,77,33,13,SANS,color='#8c897e')
  txt('mirror-label','staying\nready',179,414,67,33,13,SANS,color='#8c897e')
  txt('visor-label','catching shade',31,499,129,23,12.5,SANS,color='#8c897e')
  txt('bike-label','breezy\nbike rides',357,482,77,36,12.5,SANS,color='#8c897e')
  txt('status','Do Not Disturb\nOn',307,47,104,44,11,SANS,color='#f9f8f2',frame='pill',fill='#26231d',line=1.1);txt('brb','BRB…',342,99,56,21,13,SANS,color='#8c897e')
  for i,(x,y,r) in enumerate([(267,81,0),(390,248,0),(41,357,0)]):arrow(f'arrow-{i}',x,y,15,24,r)
 if n==34:
  txt('title','WHAT’S IN MY BAG',34,39,385,47,34,SANS,900,spacing=-1.8,color='#522f21');txt('subtitle','(spring edition)',130,83,203,32,23,SANS,400,spacing=-1.3,color='#8b91cd')
  labels=[('claw clip',17,129,85,19,0),('journal',114,126,86,20,0),('wallet',204,140,69,21,0),('stack the\nodds',278,126,75,30,0),('digital camera',341,129,100,23,8),('headphones',17,248,91,22,-4),('mini\nperfume',104,262,58,30,-3),('sunglasses',29,368,105,22,0),('lip balm',30,441,92,24,7),('mints',346,218,65,22,-5),('snack',295,282,58,19,-5),('mini\nmascara',375,306,67,30,-3),('phone',327,400,60,22,0),('keys',391,448,56,22,7)]
  for i,(v,x,y,ww,hh,r) in enumerate(labels):txt(f'label-{i}',v,x,y,ww,hh,17,HAND,color='#4c3327',rotation=r)
  txt('footer','@yourdailyedit',162,516,148,24,14,SANS,700,color='#7f8bc5')
 if n==35:
  txt('title','THE BEAUTY',36,22,204,38,31,SERIF,spacing=1.4);txt('edit','EDIT.',235,30,160,73,62,BODONI,style='italic',spacing=-2)
  txt('intro','The Beauty Edit rotates with our routines. This edition,\nwe’re reaching for the products pulling us through the\ncolder months. A few thoughtful additions to make\neveryday rituals feel a little more intentional.\nSmall additions. Noticeable difference.',45,67,180,73,7.5,SERIF,align='left',line=1.3)
  for i,(x,y) in enumerate([(13,220),(239,227),(33,440),(258,387)]):txt(f'number-{i}',f'({i+1:02})',x,y,24,21,16,SERIF)
  for i,(v,x,y,ww,hh) in enumerate([('DIOR\nSolar Self-Tanning\nDrops',12,249,52,52),('Parfums de Marly\nAthenaïs fragrance',224,250,74,43),('Maison Francis\nKurkdjian\nBaccarat Rouge 540\nScented Hand Cream',15,466,81,64),('Danessa Myricks\nBeauty\nTeardrop Kabuki\nComplexion Brush',249,418,72,65)]):txt(f'label-{i}',v,x,y,ww,hh,6.6,SANS,align='left',line=1.28)
  txt('footer','the beauty edit',166,569,97,17,8,SANS)
 if n==36:
  txt('part','PART 4',35,39,65,13,7,SERIF,700);txt('intro','GIFT GUIDE FOR THE GIRLS',147,39,151,13,7,SERIF,700);txt('edit','THE BEAUTY EDIT',344,39,76,13,7,SERIF,700)
  txt('title','the clean girl\nminimalist',32,69,372,104,47,SANS,1000,spacing=-2,line=.94)
  for i,(x,y) in enumerate([(204,405),(116,208),(10,279),(310,481),(15,430),(329,183),(24,178),(157,298),(250,237),(279,358)]):txt(f'number-{i}',f'({i+1:02})',x,y,24,16,8,SANS)
  txt('legend-left','1. Gold Hoops\n2. Lip Gloss Set\n3. Claw Clip Set\n4. Room Spray\n5. Zip Pouch',131,492,90,64,9,SERIF,align='left',line=1.12)
  txt('legend-right','6. Reusable Eye Patches\n7. Roll-on Perfume\n8. Silk Scrunchies\n9. Water Bottle\n10. Bodycare Set',220,492,103,64,9,SERIF,align='left',line=1.12)
 if n==37:
  green='#61705a';txt('eyebrow','the content creator',141,208,174,23,12,SANS,color=green)
  txt('title','“I have bills to pay”',117,232,213,33,26,SERIF,spacing=-.7,color=green);txt('subtitle','the bills:',165,264,131,32,27,ITALIC,style='italic',color=green)
  txt('bubble','it’s literally my job to be camera ready',122,306,201,24,10.5,SANS,500,color='#ffffff',frame='bubble',fill='#0789ff',line=1.1)
 if n==38:
  cream='#f6ebdd';txt('top-left','the gift edit',20,18,85,18,10,SERIF,color=cream);txt('top-center','amazon',186,17,78,18,11,SERIF,color=cream);txt('top-right','river brie',353,18,77,18,10,SERIF,color=cream)
  txt('title','Amazon\nGift Guides',160,211,154,69,31,SCRIPT,color=cream,line=1.0);txt('subtitle','For the cool girl',165,280,150,26,16,SERIF,color=cream)
  deco('footer-rule',0,528,w,1,'<path d="M0 .5 H447" stroke="#dbbbca" stroke-width=".5"/>');txt('footer','@YourGiftEdit',161,536,132,17,9,SERIF,color=cream)
 if n==48:
  txt('status','Do Not Disturb\nOn',161,208,145,33,10,SANS,color='#1b1b1b',frame='pill',fill='#f6f6f6',line=1.08)
  txt('title','me glowing this fall',122,263,218,31,24,SANS,600,spacing=-.6)
 title,cat,bg=meta[n];W,H=735,h*s
 p=dict(templateId='beauty' if cat=='Beauty' else 'moodboard',layoutPreset='freeform',backgroundPreset='white',customBackgroundColor=bg,patternPreset='none',layeredTemplate=True,hasAuthoredTitle=(n!=28),defaultItemPresentation=dict(preset='minimal',imageFit='contain',showName=False,showPrice=False,showBrand=False,showSource=False,showAvailability=False))
 if n==31:p.update(backgroundImage=f'/template-assets/third-batch/t{n}/background.svg',backgroundImageFit='cover',backgroundImagePosition='center')
 template=dict(id=f't{n}-'+title.lower().replace('’','').replace('·','').replace('?','').replace(' ','-'),name=title,category=cat,description=f'T{n} · Individually placed transparent products, editable text and a recreated background.',tags=[f'T{n}','reference','layered'],preview=dict(accent=bg,imageUrl=f'/template-assets/third-batch/t{n}/preview.svg'),bounds=dict(width=W,height=H),boards=[dict(id=f't{n}-board',title=title,x=0,y=0,width=W,height=H,presentation=p,styleOverrides=dict(borderStyle='none',corners='square'),children=children)])
 u.render_preview(template,folder/'preview.svg');templates.append(template)
 manifest[f'T{n}']=dict(source=f'sheets/T{n}.png',size=[w,h],products=records,fontMatches=sorted(set(c.get('fontFamily','') for c in children if c['kind']=='text')),textGeometry=[{k:c[k] for k in ['id','content','x','y','width','height','fontSize','fontFamily','fontWeight','fontStyle','letterSpacing','lineHeight','textAlign','rotation']} for c in children if c['kind']=='text'],background='Recreated from solid fills and vector geometry; never the source reference as a board background.')
for n in ns:
 if not (S/f'T{n}.png').exists():shutil.copyfile(INPUT/f'T{n}.png',S/f'T{n}.png')
 make(n)
(ROOT/'src/thirdBatchTemplates.json').write_text(json.dumps(templates,indent=2)+'\n');(A/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
(A/'FONT-MATCHES.md').write_text('''# T23–T38 and T48 reconstruction notes\n\nFont matches are visual approximations, not assertions of the original font names. CuraSerif is used for editorial Roman serif; CuraBodoni for high-contrast fashion headlines; CuraPinkSerif for delicate italic captions; CuraDM Sans for geometric sans headings and labels; CuraCaveat and CuraAllura for handwritten and script details. The Holiday Gift Guide legend uses the browser monospace stack. All fonts already ship with Cura.\n\nThe manifest records every editable text box’s position, dimensions, point size in board units, line-height, tracking, font, alignment and rotation. Source angles remain baked into the product pixels; their transform rotation is zero to avoid double rotation. Items remain independent product layers, except naturally paired sets. Source sheet and silhouette coordinates are retained for reproducibility. Backgrounds are solid paint or freshly drawn vector geometry.\n\nT24’s broad arched heading is represented by a live serif headline in the same upper region. T31’s flowing ribbon copy uses separate rotated live text boxes. Product labels are editable; numerical product prices are omitted rather than presented as current prices.\n''')
print('Prepared',len(templates),'templates;',sum(len(x['products']) for x in manifest.values()),'product layers.')
