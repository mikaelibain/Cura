"""Build T11, T12, T15–T22 from their supplied transparent sheets."""
from pathlib import Path
from PIL import Image
import json,importlib.util
spec=importlib.util.spec_from_file_location('template_assets',Path(__file__).with_name('template-assets.py'));util=importlib.util.module_from_spec(spec);spec.loader.exec_module(util)
ROOT=util.ROOT;ASSETS=ROOT/'public/template-assets/next-ten';SHEETS=ASSETS/'sheets'
SANS='CuraDM Sans, Arial, sans-serif';SERIF='CuraSerif, Georgia, serif';BODONI='CuraBodoni, serif';HAND='CuraCaveat, cursive';SCRIPT='CuraAllura, cursive'
regions=json.loads((ROOT/'scripts/next-ten-regions.json').read_text())
# product name, rectangle, optional silhouette polygon (for products touching the basket).
def item(label,rect,poly=None):return (label,rect,poly)
custom={
11:[item('Chanel blush compact',(86,177,181,263)),item("L’Occitane Shea Butter hand cream",(185,170,395,246),[(186,170),(395,183),(395,231),(186,245)]),item('Rituals Ayurveda shower foam',(0,275,188,340)),item('Clarins body lotion',(187,242,290,434),[(187,242),(290,242),(277,398),(277,433),(204,433),(203,398)]),item('Clarins Lip Perfector',(287,241,329,370)),item('Sol de Janeiro Bom Dia body cream',(68,341,201,398)),item('Rouge Dior lipstick',(272,365,418,406)),item('Chanel N°5 perfume',(73,397,180,568)),item('Aesop Resurrection hand balm',(192,435,247,588)),item('Charlotte Tilbury Beauty Light Wand',(269,413,319,594))],
12:[item('Christmas tree serving tray',(46,154,154,255),[(111,156),(124,165),(129,182),(140,197),(141,211),(151,231),(153,245),(134,254),(104,253),(79,249),(57,240),(47,231),(50,221),(67,207),(77,195),(86,176),(102,168)]),item('Gingerbread Christmas mug',(250,151,337,242),[(305,151),(320,151),(321,166),(312,178),(311,185),(325,184),(336,190),(337,211),(325,223),(315,226),(310,238),(291,242),(263,237),(253,226),(250,187),(257,174),(280,164),(298,168),(300,158)]),item('Festive phone case',(182,244,219,312),[(185,246),(215,244),(219,252),(218,307),(213,312),(186,311),(182,305),(182,252)]),item('Tartan wool scarf',(220,248,311,346),[(259,248),(310,262),(300,301),(281,346),(257,337),(220,324),(237,281)]),item('Mini Christmas tree décor set',(48,272,141,367),[(69,281),(77,287),(82,300),(84,289),(92,272),(97,279),(98,295),(111,305),(116,296),(121,303),(125,317),(139,339),(136,347),(119,349),(124,358),(113,360),(104,357),(102,367),(90,363),(80,357),(69,359),(70,351),(51,348),(48,342),(52,328),(58,317),(59,301)]),item('Holly dessert plate',(155,338,237,416),[(186,338),(204,338),(219,347),(229,361),(237,377),(235,392),(224,405),(208,415),(190,416),(174,410),(163,398),(155,381),(157,365),(168,350)]),item('Christmas candle gift set',(243,341,356,445),[(285,341),(302,348),(329,344),(334,351),(354,353),(356,399),(346,403),(346,424),(334,426),(334,441),(316,445),(301,441),(300,434),(284,436),(279,429),(259,438),(245,434),(243,409),(250,402),(251,378),(261,371),(267,357),(284,352)]),item('Christmas knit throw gift set',(48,383,181,516),[(90,383),(108,383),(120,394),(124,398),(144,397),(151,426),(167,435),(173,449),(181,462),(180,487),(166,497),(143,505),(105,516),(86,514),(66,501),(54,492),(48,470),(51,452),(68,442),(74,434),(70,409),(78,397),(84,396)]),item('Glowing Christmas tree lamp',(183,421,256,526),[(214,421),(220,429),(225,427),(224,439),(233,452),(236,468),(244,481),(249,497),(256,506),(249,514),(245,524),(206,526),(201,517),(183,508),(191,493),(196,477),(202,466),(205,448),(212,437)])],
15:[item('Vintage watch',regions['15'][3]),item('Blue-light glasses',regions['15'][5]),item('Tote organizer',regions['15'][9]),item('Fountain pen set',(162,370,264,483)),item('Coffee tumbler',regions['15'][2]),item('Leather planner',regions['15'][6]),item('Business card holder',regions['15'][0]),item('Character mug',regions['15'][1]),item("L’Occitane hand cream",regions['15'][4]),item('Succulent plant',regions['15'][10])],
16:[item('Sonny Angel figurine',regions['16'][0]),item('Euro coin',regions['16'][1]),item('Tampon',regions['16'][2]),item('Pink claw clip',regions['16'][3]),item('Bow knitted bag',regions['16'][4],[(206,110),(225,114),(242,134),(252,179),(262,228),(279,270),(299,333),(317,404),(334,477),(331,490),(119,491),(115,478),(132,408),(149,343),(162,293),(176,241),(182,199),(187,153),(195,123)]),item('AirPods',regions['16'][5]),item('Sunglasses',regions['16'][6]),item('Lip liner',regions['16'][7]),item('Blotting sheets',regions['16'][8]),item('Comb and hair grips',regions['16'][9]),item('Pink gum',regions['16'][10]),item('Bottle opener',regions['16'][11])],
17:[item('Coach card holder',regions['17'][0]),item('Kiko coloured lip balm',(163,85,217,149)),item('Clarins lip oil',regions['17'][3]),item('Grown Alchemist lip balm',regions['17'][4]),item('AirPods',regions['17'][5]),item('Wet hairbrush',regions['17'][6]),item('Ouai hair and body mist',regions['17'][7]),item('Sony digital camera',regions['17'][8]),item('Blue-light glasses',regions['17'][9]),item('Suede shoulder bag',(60,293,349,582)),item('Kiko lip liner',(57,327,111,421)),item('French hair pin',regions['17'][12])],
20:[item('Manicure set',regions['20'][1]),item('Wax warmer',(167,79,251,174)),item('Wax spatulas',(253,85,292,174)),item('Pedicure tub',regions['20'][0]),item('Kiss press-on nails',regions['20'][3]),item('Press-on nail set',regions['20'][7]),item('GiGi hard wax beads',(157,198,232,295)),item('GiGi pre-wax cleanser',(231,217,257,295)),item('GiGi after-wax oil',(257,235,283,295)),item('Kiss lash glue',regions['20'][5]),item('False eyelash set',regions['20'][6]),item('Nail drill kit',(13,318,145,405)),item('Waxing kit',regions['20'][11]),item('Three-way mirror',regions['20'][12]),item('Sectioning comb',regions['20'][14]),item('Sectioning clips',regions['20'][15]),item('Wax strip set',regions['20'][16]),item('Hair dryer styling set',(303,434,427,534))],
21:[item('Nespresso coffee machine',regions['21'][0]),item('Loewe candle',(219,37,296,130),[(247,37),(278,39),(295,52),(292,115),(283,127),(256,130),(231,123),(219,111),(222,56),(229,43)]),item('Hermès blanket',(275,80,441,184),[(329,80),(383,82),(441,107),(441,169),(398,184),(353,180),(305,164),(275,151),(276,110)]),item('Salt and pepper mill set',(151,79,219,186)),item('Porsche Racing Moments book',regions['21'][4]),item('DAR Proyectos puzzle',regions['21'][5]),item('Obakki glassware set',(32,239,149,392),[(111,239),(130,240),(140,259),(145,286),(143,338),(147,369),(138,385),(115,392),(102,387),(97,365),(93,384),(80,391),(59,390),(49,388),(43,388),(33,383),(32,374),(45,369),(49,330),(37,326),(33,309),(32,280),(74,280),(77,312),(71,327),(61,332),(61,372),(72,378),(88,374),(90,332),(85,327),(82,280),(105,280),(109,253)]),item('Assouline bookstand',(132,325,319,392),[(162,332),(227,325),(312,326),(319,341),(287,373),(298,381),(278,389),(240,388),(214,392),(178,386),(154,379),(153,373),(174,363),(132,344),(135,330)]),item('Saje diffuser',regions['21'][7]),item('Sans Savon hand wash',regions['21'][9]),item('Ca’ del Bosco sparkling wine',regions['21'][10]),item('Loro Piana chessboard',regions['21'][11])]
}
names={18:['Iced matcha','AirPods','Saint Laurent wallet','Gucci sunglasses','Rhode lip balm','Green bow bag','Orange phone','Pink Stanley tumbler','Giorgio Armani perfume'],19:['Reed diffuser','Beaded ceramic bowl','Good Morning mug','Burgundy candle','UGG slippers'],22:['Velvet jewellery case','Ice bag','Eye patch tin','Striped pouch','Textured clutch','Green notebook','Pink beauty pot','Zebra heels','Travel jewellery case','Green drop earrings','Gold star charm','Monogram tumbler','Zebra swimsuit','Brown sunglasses','Blow-dry spray','Black keychain charm','Gold tin','Leather vanity case','Beauty compact duo']}
# T22's final two entries are supplied in the reverse spatial order.
names[22]=['Velvet jewellery case','Ice bag','Eye patch tin','Striped pouch','Textured clutch','Green notebook','Pink beauty pot','Zebra heels','Travel jewellery case','Green drop earrings','Gold star charm','Monogram tumbler','Zebra swimsuit','Brown sunglasses','Blow-dry spray','Black keychain charm','Gold tin','Beauty compact duo']
custom[22]=[item(label,rect) for label,rect in zip(names[22],regions['22'])]
# Split the gold tin from the touching leather vanity case in the source sheet.
custom[22][16]=item('Gold travel tin',(230,432,330,482));custom[22].append(item('Leather vanity case',(205,485,330,605)))
meta={11:('Holiday Beauty Edit','Beauty','#ffffff'),12:('Christmas Basket','Home','#fbf6f0'),15:('The Corporate Girl Boss','Planning','#fff7ff'),16:('The Bow Bag Edit','Fashion','#fff9f3'),17:("What’s in My Bag",'Fashion','#fcf8f2'),18:('My Summer Essentials','Fashion','#f3f2e9'),19:('A Guide to Cosy September','Home','#eeeae0'),20:('Maintenance Day at Home','Beauty','#efb4c1'),21:('For the Host','Home','#ffffff'),22:('Little Luxuries','Fashion','#ffffff')}
custom[16]=[(label,rect,None if label=='Bow knitted bag' else poly) for label,rect,poly in custom[16]]
all_templates=[];manifest={}
for n in [11,12,15,16,17,18,19,20,21,22]:
 source=Image.open(SHEETS/f'T{n}.png').convert('RGBA');w,h=source.size;scale=735/w;folder=ASSETS/f't{n}';folder.mkdir(exist_ok=True);children=[];records=[]
 defs=custom.get(n) or [item(label,rect) for label,rect in zip(names[n],regions[str(n)])]
 if n==19:defs=[defs[i] for i in [1,3,2,4,0]]
 for i,(label,rect,poly) in enumerate(defs):
  crop,position=util.isolate(source,rect,poly);x,y,cw,ch=position;file=f'product-{i+1:02}.png'
  if n==17 and label=='Suede shoulder bag':
   file='bag-blank.png';x,y,cw,ch=60,293,289,289
  else:crop.save(folder/file)
  children.append(dict(id=f't{n}-product-{i+1}',kind='placeholder',label=label,x=x*scale,y=y*scale,width=cw*scale,imageHeight=ch*scale,initialImageUrl=f'/template-assets/next-ten/t{n}/{file}'))
  records.append(dict(label=label,file=file,sourceRect=[x,y,cw,ch],generatedTextRemoval=(n==17 and label=='Suede shoulder bag')))
 def txt(id,content,x,y,width,height,size,font=SANS,weight=400,style='normal',spacing=0,color='#181815',align='center',rotation=0,frame=None,line=1.06):
  children.append(dict(id=f't{n}-{id}',kind='text',content=content,x=x*scale,y=y*scale,width=width*scale,height=height*scale,fontSize=size*scale,fontFamily=font,fontWeight=weight,fontStyle=style,letterSpacing=spacing*scale,lineHeight=line,textAlign=align,color=color,rotation=rotation,zIndex=3,**({'textFrame':frame} if frame else {})))
 def deco(id,x,y,width,height,svg,rotation=0):
  (folder/f'{id}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}">{svg}</svg>')
  children.insert(0,dict(id=f't{n}-{id}',kind='decoration',x=x*scale,y=y*scale,width=width*scale,height=height*scale,imageUrl=f'/template-assets/next-ten/t{n}/{id}.svg',rotation=rotation))
 def arrow(id,x,y,ww=25,hh=26,rotation=0):deco(id,x,y,ww,hh,f'<path d="M3 2 Q1 {hh*.7} {ww-4} {hh-5} M{ww-12} {hh-5} L{ww-4} {hh-5} L{ww-7} {hh-12}" fill="none" stroke="#33312c" stroke-width=".9" stroke-linecap="round"/>',rotation)
 if n==11:
  txt('title','The holiday\nbeauty edit',45,42,330,91,37,BODONI,400,spacing=-1.3,color='#642f36')
  txt('subtitle','LITTLE LUXURIES · EVERYDAY RITUALS',70,137,280,16,7,SANS,500,spacing=1)
 if n==12:
  txt('eyebrow','MY BASKET',120,51,168,23,13,SANS,700,color='#593d2a')
  txt('title','Christmas season edition',15,91,378,48,31,BODONI,400,spacing=-1.1)
  txt('footer','AMAZON FINDINGS',82,550,244,28,10.5,SANS,400,color='#67462d',frame='pill')
  # A newly drawn wire basket, entirely separate from all product assets.
  lines=['<path d="M94 210 Q90 207 92 232 L98 474 Q98 499 120 499 H290 Q310 499 310 475 L310 209 Z" fill="none" stroke="#7892a0" stroke-width="1.4"/>']
  for yy in range(228,499,22):lines.append(f'<path d="M94 {yy} Q200 {yy+4} 310 {yy}" fill="none" stroke="#9baab0" stroke-width=".7"/>')
  for xx in range(108,308,21):lines.append(f'<path d="M{xx} 210 L{110+(xx-108)*.91} 498" fill="none" stroke="#93a5af" stroke-width=".65"/>')
  deco('basket',0,0,w,h,''.join(lines))
 if n==15:
  txt('part','PART 4',35,39,65,13,7,SERIF,700)
  txt('intro','GIFT GUIDE FOR THE GIRLS',147,39,151,13,7,SERIF,700)
  txt('edit','THE WORK EDIT',344,39,76,13,7,SERIF,700)
  txt('title','the corporate\ngirl boss',35,69,363,108,47,SANS,1000,spacing=-2,line=.94)
  for i,(x,y) in enumerate([(247,243),(122,290),(16,429),(140,390),(145,203),(309,369),(293,163),(23,148),(23,321),(306,511)]):txt(f'number-{i}',f'({i+1:02})',x,y,24,16,8.5,SANS)
  txt('legend-left','1. Vintage Watch\n2. Blue-light Glasses\n3. Tote Organizer\n4. Fountain Pen Set\n5. Coffee Tumbler',123,493,92,63,9,SERIF,align='left',line=1.12)
  txt('legend-right','6. Leather Planner\n7. Business Card Holder\n8. Character Mug\n9. Hand Cream\n10. Succulent Plant',222,493,105,63,9,SERIF,align='left',line=1.12)
 if n==16:
  labels=[('sonny angel',82,25,66,15,0),('a random euro',136,126,63,13,18),('a little essential',263,67,97,15,-15),('kiss me claw clip',42,166,102,14,-66),('airpods',91,276,66,14,25),('luna shades',289,196,95,14,13),('lip liner',32,257,58,14,25),('blotting sheets',346,329,87,14,-56),('hair comb & grips',47,400,102,14,10),('old gum (ignore this)',299,374,82,14,35),('bottle opener',342,473,88,14,-42),('adore-a-bow knitted bag',108,493,238,21,0)]
  for i,(label,x,y,ww,hh,rot) in enumerate(labels):txt(f'label-{i}',label,x,y,ww,hh,8.7,SANS,rotation=rot)
 if n==17:
  labels=[('Coach Card Holder',28,36,113,18,0),('Kiko Coloured Balm',173,49,115,18,0),('AirPods',21,122,66,17,0),('Clarins Lip Oil',228,101,95,17,0),('Grown Alchemist\nLip Balm',299,153,101,30,0),('OUAI Hair and Body Mist',104,154,150,18,0),('Wet Hair Brush',14,260,98,18,0),('Sony Digital Camera',238,216,118,18,0),('Blue Light\nGlasses',328,259,77,28,0),('Kiko Lip Liner',15,331,94,18,0),('French Hair Pin',282,316,110,18,0)]
  for i,(label,x,y,ww,hh,rot) in enumerate(labels):txt(f'label-{i}',label,x,y,ww,hh,10,HAND,rotation=rot)
  for i,(x,y,rot) in enumerate([(67,54,0),(217,68,70),(41,136,-20),(242,115,0),(314,184,45),(150,172,0),(55,279,180),(273,231,70),(352,281,90),(55,349,0),(302,332,40)]):arrow(f'arrow-{i}',x,y,20,21,rot)
  txt('title',"WHAT’S IN\nMY BAG",106,480,195,74,30,SERIF,400,line=1.1)
 if n==18:
  txt('title','My Summer\nEssentials',126,123,184,81,36,SCRIPT,line=1.05)
  labels=[('Matcha',-1,71,68,29,-76),('Airpods',145,33,71,28,-80),('wallet',286,17,74,26,-43),('Sunglasses',316,150,115,27,28),('Lip balm',18,200,86,27,25),('phone',342,284,84,27,-22),('Perfume',17,382,89,29,-22),('Bow bag\nfrom Enaé',152,363,103,46,0),('Trusty\nStanley',332,496,104,48,0)]
  for i,(label,x,y,ww,hh,rot) in enumerate(labels):txt(f'label-{i}',label,x,y,ww,hh,23,SCRIPT,rotation=rot)
  deco('circle',140,165,166,36,'<path d="M151 4 C119 -4 30 1 10 12 C-14 27 39 37 105 31 C159 26 182 7 151 4 M50 2 C80 -2 111 0 129 3" fill="none" stroke="#f18d94" stroke-width="2.5" stroke-linecap="round"/>')
  arrow('bag-arrow',239,347,35,44,195);arrow('cup-arrow',353,449,43,52,195)
  txt('brand','ENAÉ',182,526,76,27,22,SANS,1000,color='#f2a0ac')
 if n==19:
  txt('title','a guide to\ncosy September',51,65,260,58,25,BODONI,400,spacing=-.8,color='#7c4146',align='left',line=.95)
  txt('intro','Slow mornings, soft textures and cosy evenings.\nAn edit of autumn favourites for you and your home,\nbringing warmth, comfort and a little everyday luxury.',53,122,309,39,10.2,SERIF,400,spacing=-.25,color='#7c4146',align='left',line=1.08)
  for i,(x,y) in enumerate([(59,193),(62,323),(184,251),(221,391),(294,193)]):txt(f'number-{i}',f'({i+1:02})',x,y,20,19,15,SERIF,color='#7c4146')
 if n==20:
  txt('title','Maintenance',105,0,250,34,31,SERIF,spacing=-.8)
  txt('subtitle','Day at Home',110,28,250,46,38,SCRIPT)
  bow='<path d="M22 13 C4 -6 -9 5 4 14 C9 18 16 16 22 13 C37 -6 50 5 40 13 C34 18 28 16 22 13 M20 15 L11 43 L19 38 L25 16 M25 15 L36 41 L41 38 L29 15" fill="#fff3dc" stroke="#d9a9a0" stroke-width=".6"/>'
  deco('bow-left',29,14,45,45,bow);deco('bow-right',373,14,45,45,bow)
  captions=[('manicure set',10,177,146,24),('wax warmer & spatulas',156,177,141,24),('pedicure tub',301,177,139,24),('press-on nails',10,294,144,23),('waxing products',157,296,137,23),('eyelashes',301,297,140,23),('nail drill',10,406,143,25),('waxing kit',156,408,140,25),('three-way\nmirror',301,401,140,33),('sectioning tools',10,533,143,23),('wax strips',156,536,140,22),('dryer set',301,535,140,23)]
  for i,(label,x,y,ww,hh) in enumerate(captions):txt(f'label-{i}',label,x,y,ww,hh,15.5,SERIF)
 if n==21:
  txt('pretitle','FOR THE',157,231,63,16,8,SANS,700,rotation=-25)
  txt('title','HOST',161,249,138,43,43,BODONI,spacing=-2)
  txt('intro','Thoughtful home-adorning presents\nto make any space feel softer, cosier\nand all the more inviting.',149,292,151,32,8.6,SANS,line=1.2)
  labels=[('Nespresso\ncoffee machine',27,129,91,22),('Loewe candle',224,20,79,13),('Hermès blanket',302,66,96,16),('Salt and\npepper mills',147,51,69,26),('Porsche Racing\nMoments',43,234,110,23),('DAR Proyectos\npuzzle',166,195,59,24),('Obakki glassware set',35,393,105,18),('Assouline\nbookstand',282,381,48,22),('Saje diffuser',326,196,77,14),('Sans Savon\nhand wash',324,486,79,22),('Ca’ del Bosco\nsparkling wine',234,409,43,31),('Loro Piana chessboard',61,526,195,20)]
  for i,(label,x,y,ww,hh) in enumerate(labels):txt(f'label-{i}',label,x,y,ww,hh,6.5,SANS,line=1.1)
 if n==22:
  # No title is added over this dense, image-first reference; the editable board
  # name appears above the board instead.
  pass
 title,category,bg=meta[n];W,H=735,h*scale;presentation=dict(templateId='beauty' if category=='Beauty' else 'moodboard',layoutPreset='freeform',backgroundPreset='white',customBackgroundColor=bg,patternPreset='none',layeredTemplate=True,hasAuthoredTitle=(n!=22),defaultItemPresentation=dict(preset='minimal',imageFit='contain',showName=False,showPrice=False,showBrand=False,showSource=False,showAvailability=False))
 if n==20:
  background=f'/template-assets/next-ten/t{n}/background.svg';(folder/'background.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}"><defs><radialGradient id="g"><stop stop-color="#f7c8cd"/><stop offset="1" stop-color="#edacbb"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>');presentation.update(backgroundImage=background,backgroundImageFit='cover',backgroundImagePosition='center')
 slugs={11:'holiday-beauty-edit',12:'christmas-basket',15:'corporate-girl-boss',16:'bow-bag-edit',17:'whats-in-my-bag',18:'summer-essentials',19:'cosy-september',20:'maintenance-day',21:'for-the-host',22:'little-luxuries'}
 template=dict(id=f't{n}-{slugs[n]}',name=title,category=category,description=f'T{n} · Editable layers with individually placed product cutouts.',tags=[f'T{n}','reference','layered'],preview=dict(accent=bg,imageUrl=f'/template-assets/next-ten/t{n}/preview.svg'),bounds=dict(width=W,height=H),boards=[dict(id=f't{n}-board',title=title,x=0,y=0,width=W,height=H,presentation=presentation,styleOverrides=dict(borderStyle='none',corners='square'),children=children)])
 util.render_preview(template,folder/'preview.svg');all_templates.append(template);manifest[f'T{n}']=dict(source=f'sheets/T{n}.png',size=[w,h],products=records,fontMatches=sorted(set(c.get('fontFamily','') for c in children if c['kind']=='text')))
(ROOT/'src/nextTenTemplates.json').write_text(json.dumps(all_templates,indent=2)+'\n');(ASSETS/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('Prepared',len(all_templates),'templates and',sum(len(t['products']) for t in manifest.values()),'product cutouts.')
