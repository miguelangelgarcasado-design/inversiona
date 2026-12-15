// Fase 73: lectura documental SEC bajo demanda (compatible con cronologia F63).
// La clasificacion prudente de ofertas y ventas se realiza en index.html.
// No confirma ejecuciones, no guarda datos ni cambia cartera o reglas del radar.
const responder=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const MAX_BYTES = 2_500_000;// Fase 73: lectura documental SEC bajo demanda (compatible con cronologia F63).
// La clasificacion prudente de ofertas y ventas se realiza en index.html.
// No confirma ejecuciones, no guarda datos ni cambia cartera o reglas del radar.
const responder=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const MAX_BYTES = 2_500_000;
const limiteLectura = {
  error: 'El documento supera el límite de lectura de 2,5 MB. Consulta el original en la SEC.',
  status: 413
};
function entidades(s){return s.replace(/&#(x[0-9a-f]+|\d+);/gi,(_,n)=>{const c=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):parseInt(n,10);return c>=32&&c<=0x10ffff?String.fromCodePoint(c):' ';}).replace(/&(?:nbsp|amp|lt|gt|quot|apos|ndash|mdash);/gi,m=>({'&nbsp;':' ','&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&ndash;':'-','&mdash;':'-'}[m.toLowerCase()]||' '));}
function normalizar(html){return entidades(html.replace(/<(?:script|style|noscript|svg|head)\b[^>]*>[\s\S]*?<\/\s*(?:script|style|noscript|svg|head)\s*>/gi,' ').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ')).trim();}
async function textoAcotado(res){
 const size=Number(res.headers.get('content-length')||0);
 if(size>MAX_BYTES){
   await res.body?.cancel().catch(()=>{});
   return limiteLectura;
 }
 let total=0;const trozos=[];const reader=res.body?.getReader();
 if(!reader)return {error:'No se ha podido leer el documento',status:502};
 let truncado=false;
 try{while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BYTES){truncado=true;break;}trozos.push(value);}}
 finally{if(truncado)await reader.cancel().catch(()=>{});reader.releaseLock();}
 if(truncado)return limiteLectura;
 const data=new Uint8Array(total);let pos=0;for(const b of trozos){data.set(b,pos);pos+=b.length;}
 return {texto:new TextDecoder('utf-8',{fatal:false}).decode(data),bytesAnalizados:total,truncado:false};
}
const TEMAS=[
 ['oferta / registro',/\b(?:shelf registration|registration statement|prospectus supplement|public offering|registered direct offering|securities purchase agreement|underwritten offering|offering price)\b/gi],
 ['ATM / ventas en mercado',/\b(?:at.the.market|sales agreement|equity distribution agreement|distribution agent|sales agent)\b/gi],
 ['warrants / convertibles',/\b(?:warrants?|convertible (?:notes?|debt|securities)|exercise price|conversion price)\b/gi],
 ['emisión / acciones',/\b(?:shares issued|shares sold|issuance of shares|common stock|gross proceeds|net proceeds|shares outstanding)\b/gi],
 ['liquidez / financiación',/\b(?:going concern|liquidity|cash runway|working capital|additional financing|capital requirements)\b/gi]
];

// Fase 53: pistas de frases literales, nunca un sumatorio ni confirmación
// de ejecución. Cada resultado pertenece SOLO al documento consultado.
function pistasFinanciacionF53(texto){
 const patrones=[
  ['Oferta de acciones anunciada', /(?:we are offering|we offered|offering of|public offering of)\s.{0,100}?(?:[\d,]+)\s+shares/gi],
  ['Acciones declaradas como vendidas', /(?:sale of|sold|sales of)\s+(?:[\d,]+)\s+shares/gi],
  ['Ventas mediante ATM', /(?:[\d,]+)\s+shares.{0,85}?(?:at.the.market|ATM program)/gi],
  ['Precios de oferta por acción, incluidos supuestos', /\b(?:offering price|public offering price|price to public)\s*(?:of|at|is|was|:)?\s*\$\s*\d+(?:,\d{3})*(?:\.\d+)?\s*(?:per\s+(?:common\s+)?share|\/\s*share)\b/gi],
  ['Importes ATM o capacidad futura', /(?:up to an aggregate of|up to a total of|net proceeds of)\s+\$[\d,.]+\s*(?:million|billion)?/gi]
 ];
 const pistas=[],vistos=new Set();
 for(const [etiqueta,re] of patrones){
   let m,n=0;
   while((m=re.exec(texto))&&n<2&&pistas.length<10){
     const inicio=Math.max(0,m.index-100),fin=Math.min(texto.length,m.index+m[0].length+105);
     const extr=texto.slice(inicio,fin).trim();
     const clave=etiqueta+':'+m[0].toLowerCase().replace(/\s+/g,' ');
     if(vistos.has(clave))continue;
     vistos.add(clave);pistas.push({etiqueta,texto:(inicio?'…':'')+extr+(fin<texto.length?'…':'')});n++;
   }
 }
 return pistas;
}

// Fase 67: busqueda independiente y acotada de menciones de oferta
// en el texto normalizado del documento SEC leido. No reutiliza el limite
// de 8 cifras de cifrasF57. Un resultado es una mencion, NO ejecucion.
function ofertasF63(texto){
 const patrones=[
  {tipo:'Oferta anunciada',re:/\b(?:we are offering|we propose to offer|we offer|public offering of|underwritten offering of)\s+(\d[\d,]{2,})\s+shares\b/gi}
 ];
 const r=[],vistos=new Set();
 for(const p of patrones){let m,n=0;while((m=p.re.exec(texto))&&n<5&&r.length<6){
   const cantidad=m[1].replace(/,/g,'');
   if(!/^\d{3,13}$/.test(cantidad)||vistos.has(cantidad))continue;
   vistos.add(cantidad);n++;
   const a=Math.max(0,m.index-100),b=Math.min(texto.length,m.index+m[0].length+140);
   r.push({tipo:p.tipo,cantidad:m[1],fragmento:(a?'…':'')+texto.slice(a,b)+(b<texto.length?'…':'')});
 }}
 const capacidad=/\b(?:aggregate offering price of up to|up to)\s+\$\s*(\d+(?:,\d{3})*(?:\.\d+)?)(?:\s+(million|billion)\b)?\s+(?:of\s+(?:(?:class\s+[a-z]\s+)?common stock|ordinary shares)\b|from time to time\b)/gi;
 for(const m of texto.matchAll(capacidad)){
   if(r.length>=6)break;
   const valor='$'+m[1]+(m[2]?' '+m[2].toLowerCase():'')+' USD';
   const clave='capacidad|'+valor;
   if(vistos.has(clave))continue;
   vistos.add(clave);
   const a=Math.max(0,m.index-100),b=Math.min(texto.length,m.index+m[0].length+140);
   const antes=texto.slice(Math.max(0,m.index-180),m.index);
   const despues=texto.slice(m.index+m[0].length,m.index+m[0].length+850);
   const folletoBase=/\b(?:securities|units)\b.{0,120}\b(?:total|aggregate)\s+(?:offering price|value)\s+of\s*$/i.test(antes)
     && /^\s+under this prospectus\b/i.test(despues);
   const programaATM=/\b(?:aggregate offering price of up to|of\s+(?:(?:class\s+[a-z]\s+)?common stock|ordinary shares))\b/i.test(m[0])
     && /\bat[\s-]+the[\s-]+market\b/i.test(despues)
     && /\b(?:sales agreement|sales agent)\b/i.test(despues);
   const alcance=folletoBase?'folleto_base':programaATM?'programa_atm':null;
   r.push({tipo:'Capacidad anunciada',alcance,valor,fragmento:(a?'…':'')+texto.slice(a,b)+(b<texto.length?'…':'')});
 }
 return r;
}

// Fase 57: se extraen hasta 8 referencias cuantitativas POR DOCUMENTO. No se
// agregan ni convierten en una cifra de dilución. Los patrones son incompletos.
function cifrasF57(texto){
 const reglas=[
  {tipo:'Oferta anunciada',estado:'Presentación/oferta; ejecución no acreditada',re:/(?:we are offering|we propose to offer|public offering of)\s+([\d,]{3,})\s+shares\b/gi,valor:m=>m[1]+' acciones'},
  {tipo:'Venta declarada en texto',estado:'El texto afirma una venta; cotejar periodo, cierre y anexos',re:/(?:sold|sale of|sales of)\s+([\d,]{3,})\s+shares\b/gi,valor:m=>m[1]+' acciones'},
  {tipo:'Importe obtenido declarado',estado:'El texto menciona ingresos; verificar si son netos, brutos o estimados',re:/(?:net proceeds (?:from|of)|gross proceeds (?:from|of))\s+.{0,35}?\$([\d,.]+)\s*(million|billion)?\b/gi,valor:m=>'$'+m[1]+' '+(m[2]||'USD (escala no indicada)')},
  {tipo:'Capacidad o importe máximo',estado:'Límite o capacidad anunciada; no es financiación ejecutada',re:/up to (?:an aggregate of|a total of|approximately)\s+\$([\d,.]+)\s*(million|billion)?\b/gi,valor:m=>'$'+m[1]+' '+(m[2]||'USD (escala no indicada)')},
  {tipo:'Precio público de oferta',estado:'Precio citado; no valida suscripción ni ejecución',re:/\b(?:(assumed|hypothetical|illustrative|estimated)\s+)?(?:public offering price|offering price|price to public)\s*(?:of|at|is|was|:)?\s*\$\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:per\s+(?:common\s+)?share|\/\s*share)\b/gi,valor:m=>'$'+m[2]+' / acción',tipoSiSupuesto:'Supuesto de cálculo de la oferta'},
  {tipo:'Cotización de referencia',estado:'Precio histórico de mercado citado en el documento',re:/\b(?:last reported (?:sale|closing) price|closing price(?=\s+of\s+(?:(?:our|the)\s+)?(?:common stock|ordinary shares)\b))\b[^.!?;$]{0,180}\$\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:per\s+share|\/\s*share)\b/gi,valor:m=>'$'+m[1]+' / acción'}
 ];
 const encontrados=[],vistos=new Set();
 for(const r of reglas){let m,n=0;while((m=r.re.exec(texto))&&n<2&&encontrados.length<8){
   const key=r.tipo+':'+m[0].toLowerCase().replace(/\s+/g,' ');
   if(vistos.has(key))continue;vistos.add(key);n++;
   const desde=Math.max(0,m.index-85),hasta=Math.min(texto.length,m.index+m[0].length+115);
   const supuesto=Boolean(r.tipoSiSupuesto&&m[1]);
   encontrados.push({tipo:supuesto?r.tipoSiSupuesto:r.tipo,estado:supuesto?'Precio ilustrativo usado para estimar la oferta':r.estado,valor:r.valor(m),fragmento:(desde?'…':'')+texto.slice(desde,hasta)+(hasta<texto.length?'…':'')});
 }}return encontrados;
}


// Fase 59: detecta coincidencias textuales de importes dentro del documento
// consultado. No compara documentos diferentes ni infiere identidad de operaciones.
function avisosRepeticionF58(cifras){
 const grupos=new Map();
 const claveValor=c=>String(c.valor||'').toLowerCase().replace(/\s+/g,' ').trim();
 for(let i=0;i<cifras.length;i++){
   const c=cifras[i];const v=claveValor(c);
   if(!v)continue;
   const unidades=/acciones/.test(v)?'acciones':/\//.test(v)?'precio':'importe';
   const k=unidades+'|'+v;
   if(!grupos.has(k))grupos.set(k,[]);
   grupos.get(k).push({indice:i+1,tipo:c.tipo});
 }
 const repetidos=[...grupos.entries()].filter(([,g])=>g.length>1).map(([k,g])=>({
   valor:k.split('|').slice(1).join('|'),apariciones:g.length,
   referencias:g.map(x=>x.indice),tipos:[...new Set(g.map(x=>x.tipo))],
   interpretacion:'Posible repetición de una cuantía en este documento. NO sumar ni suponer que sean operaciones diferentes o iguales.'
 }));
 return {repetidos,
   alcance:'Solo este documento SEC, con un máximo de ocho referencias extraídas; no identifica solapamientos entre documentos.',
   periodos:'No verificado: las fechas de operaciones y los periodos de venta no se validan automáticamente. La fecha de presentación NO equivale a la fecha de ejecución.',
   regla:'No agregar acciones ofrecidas, ventas declaradas ni capacidad financiera; comprobar expedientes originales y anexos.'};
}

// Fase 59: etiqueta DESCRIPTIVA del propio documento. No verifica ejecución
// ni enlaza automáticamente operaciones entre distintos expedientes SEC.
function revisionDocumentoF59(texto){
 const inicio=String(texto||'').slice(0,25000);
 const preliminar=/preliminary prospectus|subject to completion|not an offer to sell/i.test(inicio);
 const prospecto=/prospectus supplement/i.test(inicio);
 const etiqueta=preliminar?'Contiene indicios de folleto preliminar':prospecto?'Contiene un suplemento de folleto':'Tipo de documento pendiente de interpretación';
 return {etiqueta, advertencia:'Clasificación literal parcial: no prueba que el documento sea definitivo ni que se haya completado una emisión. Contrastar encabezado, anexos y comunicaciones posteriores.'};
}


// Fase 67: frases documentales clasificadas; NO verifica el cierre, la fecha
// efectiva, las acciones nuevas ni su correspondencia con otros documentos.
function indiciosOperacionF64(texto){
 const reglas=[
  {tipo:'Cierre o liquidación declarados',pat:/\b(?:the offering (?:was|has been) completed|we (?:completed|closed|consummated) (?:the|our) offering|closing of (?:the|our) offering|settlement (?:occurred|date)|the offering closed)\b/gi,estado:'Frase compatible con cierre; validar sujeto, contexto y fecha efectiva'},
  {tipo:'Entrega futura o condicionada',pat:/\b(?:expect(?:s|ed)? to deliver|expected to close|anticipate(?:d)? to close|subject to (?:customary )?closing conditions|will be delivered|expected settlement|subject to completion)\b/gi,estado:'Previsión o condición; NO confirma ejecución'},
  {tipo:'Venta de acciones declarada',pat:/\b(?:we sold\s+[\d,]+\s+shares|sold an aggregate of\s+[\d,]+\s+shares|proceeds from the sale of\s+[\d,]+\s+shares|completed the sale of\s+[\d,]+\s+shares)\b/gi,estado:'Declaración histórica; cotejar periodo, operación y posibles repeticiones'},
  {tipo:'Ingresos por emisión o venta',pat:/\b(?:net proceeds (?:from|of)|gross proceeds (?:from|of)|received net proceeds of|received gross proceeds of)\b/gi,estado:'Mención económica; verificar si son ingresos efectivamente recibidos, previstos o estimados'}
 ];
 const hallazgos=[],visto=new Set();
 for(const regla of reglas){let match,n=0;while((match=regla.pat.exec(texto))&&n<3&&hallazgos.length<12){
  const a=Math.max(0,match.index-130),b=Math.min(texto.length,match.index+match[0].length+220);
  const fragmento=(a?'…':'')+texto.slice(a,b)+(b<texto.length?'…':'');
  const clave=regla.tipo+'|'+match[0].toLowerCase().replace(/\s+/g,' ');
  if(visto.has(clave))continue;visto.add(clave);n++;
  hallazgos.push({tipo:regla.tipo,estado:regla.estado,fragmento});
 }}
 return {hallazgos,limite:'Máximo 12 fragmentos encontrados en un único documento, sin lectura de anexos ni reconciliación de operaciones. La ausencia de frases no demuestra ausencia de ejecución.',confirmacionAutomatica:false};
}


// Fase 67: clasificación conservadora de indicios textuales, no verificación contable.
// Cada evidencia se refiere a ESTE documento; ninguna se consolida con otro expediente.
function clasificarContextosF65(texto){
 const t=String(texto||'');
 const reglas=[
  {estado:'Venta pasada declarada',categoria:'Ventas históricas y cobros declarados',
   patron:/\b(?:net proceeds from the sale of\s+[\d,]+\s+shares|we sold\s+[\d,]+\s+shares|sold an aggregate of\s+[\d,]+\s+shares|received (?:net|gross) proceeds of\s+\$?[\d,.]+\s*(?:million|billion)?|proceeds from (?:shares|sales) (?:sold|completed) during the (?:three|six|nine) months)\b/gi,
   motivo:'El emisor utiliza lenguaje de venta o ingresos pasados. La fecha, el importe neto y las acciones aún requieren contraste en el informe financiero.'},
  {estado:'Oferta futura o prevista',categoria:'Ofertas, destino previsto y entrega futura',
   patron:/\b(?:we are offering\s+[\d,]+\s+shares|we intend to use the net proceeds|we expect to receive (?:net|gross) proceeds|estimated (?:net|gross) proceeds|the underwriters expect to deliver|expect to deliver the shares|subject to (?:customary )?closing conditions|we may offer and sell)\b/gi,
   motivo:'Lenguaje de oferta o previsión. No demuestra que las acciones se hayan colocado ni que el emisor haya cobrado.'},
  {estado:'Pendiente de comprobar',categoria:'Menciones económicas sin ejecución acreditada',
   patron:/\b(?:preliminary cash balance|cash and cash equivalents|gross proceeds|net proceeds|offering price|shares to be issued|up to an aggregate of|closing of the offering)\b/gi,
   motivo:'La mención aislada no permite establecer si es saldo total, estimación, capacidad o ingreso cobrado.'}
 ];
 const evidencias=[],visto=new Set(),zonasClasificadas=[];
 for(const regla of reglas){
   let m,cuenta=0;
   while((m=regla.patron.exec(t))!==null&&cuenta<4&&evidencias.length<12){
     const antes=t.slice(Math.max(0,m.index-165),m.index);
     const despues=t.slice(m.index+m[0].length,Math.min(t.length,m.index+m[0].length+240));
     const fragmento=(m.index>165?'…':'')+antes+m[0]+despues+(m.index+m[0].length+240<t.length?'…':'');
     const clave=regla.estado+'|'+m[0].replace(/\s+/g,' ').toLowerCase();
     if(visto.has(clave))continue;
     if(regla.estado==='Pendiente de comprobar'&&zonasClasificadas.some(z=>m.index>=z.a-15&&m.index<z.b+15))continue;
     // Never report generic 'net proceeds' as historical sale: generics stay pending.
     visto.add(clave);cuenta++;zonasClasificadas.push({a:m.index,b:m.index+m[0].length});
     evidencias.push({estado:regla.estado,categoria:regla.categoria,coincidencia:m[0],fragmento,motivo:regla.motivo});
   }
 }
 return {evidencias,verificacion:'NINGUNA operación está verificada automáticamente. Resultados de coincidencia textual en un único documento SEC; comprobar contexto, anexos, fechas, acciones en circulación y duplicidades.',limite:'Máximo 4 citas por categoría y 12 en total. Ausencia de coincidencias no implica ausencia de emisión.',aptoParaCalcularDilucion:false};
}

// Reconoce cierres fechados y vincula solo las cifras del mismo pasaje.
function cierresDeclaradosSEC(texto){
 const cierres=[];
 const patron=/\bOn ((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4})\s*\(the\s+["“]Closing Date["”]\),\s*((?:[^.!?;$]|\.(?=,|\s*\()){1,180}?)\s+(?:consummated|closed|completed)\s+(?:a|the|its)\s+registered direct offering(?:\s*\(the\s+["“]Offering["”]\))?\s+of\s+(?:an aggregate of\s+)?(\d+(?:,\d{3})*)\s+shares\b/gi;
 for(const m of texto.matchAll(patron)){
   if(/\b(?:if|unless|would|could|might|expected|scheduled|not|never)\b/i.test(m[2]))continue;
   const desde=m.index+m[0].length;
   const resto=texto.slice(desde,desde+650);
   // El par value puede contener decimales. El precio debe abrir la oración siguiente.
   const precio=/^(?:[^.!?;]|\.(?=\d)){0,280}\.(?!\d)\s+The price for each share was\s+\$\s*(\d+(?:,\d{3})*(?:\.\d+)?)(?=\.(?!\d)|$)/i.exec(resto);
   const finPrecio=precio?precio[0].length:0;
   const bruto=/^\.\s+The Company received (?:aggregate\s+)?gross proceeds from (?:the|this) offering of\s+(approximately\s+)?\$\s*(\d+(?:,\d{3})*(?:\.\d+)?)(?:\s+(million|billion)\b)?(?=[\s,.]|$)/i.exec(resto.slice(finPrecio));
   const fin=desde+finPrecio+(bruto?.[0].length||0);
   cierres.push({
     fecha:m[1],acciones:m[3],precio:precio?.[1]||null,
     bruto:bruto?{importe:bruto[2],escala:bruto[3]?.toLowerCase()||null,aproximado:Boolean(bruto[1])}:null,
     fragmento:texto.slice(m.index,fin)
   });
   if(cierres.length===3)break;
 }
 return cierres;
}

// Un encabezado del índice no identifica al vendedor.
function vendedor70(t){
 const corte=t.search(/\btable of contents\b(?=.{0,220}\b(?:page|prospectus|summary|risk factors)\b)|\buse of proceeds\s+(?:s-)?\d+\s+selling (?:stockholders|shareholders|securityholders)\b/i);
 const portada=corte>200?t.slice(0,corte):t;
 const patron=/\b(?:selling (?:stockholders?|shareholders?|securityholders?)(?: named (?:herein|below))? (?:are offering|is offering|may (?:offer|sell)|will (?:offer|sell))\b|(?:resale|offered|sold) by (?:the |our )?(?:selling )?(?:stockholders?|shareholders?|securityholders?)\b|we (?:will not|do not) receive any proceeds (?:from|of) (?:the |any )?(?:sale|resale|offering)\b)/gi;
 for(const m of portada.matchAll(patron)){
   const antes=portada.slice(Math.max(0,m.index-100),m.index).split(/[.!?;]/).pop();
   if(!/\b(?:not|no|never|if|unless|neither)\b/i.test(antes))return m;
 }
 return null;
}
function detectarF68(texto){
 const t=texto.replace(/\s+/g,' ').trim();
 const portada=t.slice(0,6500);
 const pre=/\b(?:preliminary prospectus supplement|subject to completion)\b/i.exec(portada);
 const equity=/\b(?:common stock|ordinary shares|common shares|class [a-z] shares|american depositary shares)\b/i;
 const propuesta=/\b(?:we are offering|we offer for sale|the company is offering)\b.{0,220}?\b(?:shares|common stock|ADSs)\b/i.exec(portada);
 const importe=/\$\s*(\d{1,3}(?:,\d{3}){2,}|\d{7,}|\d+(?:\.\d+)?\s+(?:million|billion))\s+(?:(?:[a-z0-9.,&-]+ ){0,7})?(?:shares of (?:class [a-z] )?common stock|ordinary shares|common shares|american depositary shares)\b/i.exec(portada);
 const reventa=vendedor70(portada);
 const resultado=(estado,m,detalle='')=>({estado,detalle,extracto:m?t.slice(Math.max(0,m.index-55),m.index+m[0].length+85):''});
 if(pre && propuesta && equity.test(portada) && !reventa)
   return resultado('preliminar',importe||propuesta,importe?'Importe de portada · $'+importe[1]:'');
 const cautela=/\b(?:if|unless|never|not|failed|expected|expects|may|might|would|could|will|subject to|anticipated|proposed|assuming|hypothetical|pending|upon|option to)\b/i;
 function buscar(re,limite=t){
   for(const m of limite.matchAll(re)){
     const antes=t.slice(Math.max(0,m.index-250),m.index).split(/[!?;]|\.\s+/).pop();
     if(!cautela.test(antes+' '+m[0]))return m;
   }
 }
 const cierre=buscar(/\b(?:we|the company|the registrant)\s+(?:have |has )?(?:closed|completed|consummated)\s+(?:our |a |the |its )?(?:underwritten |registered |direct |public |follow-on ){0,4}offering of (?:an aggregate of )?[\d,]+(?:\.\d+)?(?: million)? shares of (?:our |its )?(?:class [a-z] )?(?:common stock|ordinary shares)\b|\b(?:we|the company|the registrant) (?:have |has )?issued and sold (?:an aggregate of )?[\d,]+(?:\.\d+)?(?: million)? shares of (?:our |its )?(?:class [a-z] )?common stock\b/gi);
 if(cierre && !pre && !reventa)return resultado('cierre',cierre);
 if(reventa)return resultado('reventa',reventa);
 const precio=buscar(/\b(?:public offering price|offering price to the public|price to (?:the )?public)(?: per share)?(?: of| is| was|:)?\s*\$\s*\d+(?:\.\d+)?\s*(?:per (?:share|ADS)\b|(?=\$))/gi,portada);
 if(!pre && precio && equity.test(portada) && (propuesta||/prospectus supplement|pricing of/i.test(portada)))
   return resultado('precio',precio);
 if(pre||propuesta||importe)return resultado('indicio',propuesta||importe||pre);
 const pista=/\b(?:at.the.market (?:sales|offering)|registered direct offering|public offering of|equity distribution agreement|issued and sold|offering of shares)\b/i.exec(t);
 if(!pista && (t.length<250 || !/[a-z]{3,}\s+[a-z]{3,}/i.test(t)))return resultado('insuficiente');
 return pista?resultado('indicio',pista):resultado('sin');
}

// La evidencia se limita al documento consultado. El nombre del formulario no prueba un cierre.
function detectar69(texto,previo){
 const p=texto.slice(0,20000).replace(/\s+/g,' ').replace(/\s+([,.])\s*(?=\d)/g,'$1').replace(/([,.]) +(?=\d)/g,'$1').trim();
 const cab=p.slice(0,2200);
 const evidencia=m=>m?p.slice(Math.max(0,m.index-45),m.index+m[0].length+65):'';
 const usd=v=>v.replace(/,/g,'').split('.')[0].replace(/\B(?=(\d{3})+(?!\d))/g,'.')+(v.includes('.')?','+v.split('.')[1]:'')+' USD';
 const anexo=/calculation of (?:filing|registration) fee(?: tables?)?/i.exec(cab);
 if(anexo && /exhibit\s*107\b|net fee due|amount of registration fee/i.test(p) && !/we are offering/i.test(cab)){
   const total=/total offering amounts?\s*:?\s*\$\s*([\d,]+(?:\.\d+)?)(?![\d,])/i.exec(p);
   return {estado:'tasas',detalle:(total?'Base de cálculo de la tasa · '+usd(total[1])+'. ':'')+'Este anexo no acredita una venta. No sumes su importe al del folleto.',extracto:evidencia(total||anexo)};
 }
 const pre=/preliminary prospectus supplement|subject to completion/i.exec(p.slice(0,3500));
 const oferta=/\b(?:we are offering|the company is offering|we hereby offer)\b.{0,220}?\b(?:shares|common stock|ADSs)\b/i.exec(p);
 const acciones=/\b(?:common stock|ordinary shares|american depositary shares|common shares)\b/i.test(p);
 const folleto=/prospectus supplement/i.test(cab);
 const reventa=vendedor70(p.slice(0,6500));
 if(reventa && oferta && oferta.index<3500)return {estado:'indicio',detalle:'Posible oferta mixta. Comprueba qué acciones ofrece la empresa y cuáles los accionistas.',extracto:evidencia(oferta)+' … '+evidencia(reventa)};
 if(reventa)return {estado:'reventa',extracto:evidencia(reventa)};
 const monto=/\$\s*((?:\d{1,3}(?:,\d{3})+|\d{5,})(?:\.\d+)?|\d+(?:\.\d+)?\s+(?:million|billion))\s+(?:[a-z0-9.,&®-]+ ){0,8}(?:shares of (?:class [a-z] )?common stock|ordinary shares|common shares|american depositary shares)\b/i.exec(p.slice(0,4500));
 const precio=/\b(?:public offering price|offering price(?: to the public)?|price to (?:the )?public)(?: per (?:share|ADS))?(?: of| is| was|:)?\s*\$\s*(\d+(?:\.\d+)?)\s*(?:per (?:share|ADS)\b|(?=\$))/i.exec(p.slice(0,6500));
 const atm=/at.the.market (?:offering|sales)|sales agreement.{0,120}from time to time/i.test(p.slice(0,4200));
 if(folleto && acciones && atm)return {estado:'programa',extracto:evidencia(/at.the.market|sales agreement/i.exec(p))};
 if(folleto && acciones && (oferta||monto||precio)){
   let detalle='';
   if(monto){
     const n=monto[1].split(' ');
     detalle='Importe de portada · '+(n.length===1?usd(n[0]):n[0].replace('.',',')+(/^million$/i.test(n[1])?' millones':' mil millones')+' de USD');
   }
   if(pre)return {estado:'preliminar',detalle,extracto:[pre,monto,oferta].filter(Boolean).map(evidencia).join(' … ')};
   if(precio && Number(precio[1])>0 && !/estimated|assumed|hypothetical|illustrative|proposed|maximum/i.test(p.slice(Math.max(0,precio.index-65),precio.index)))
     return {estado:'precio',detalle:'Precio de oferta · '+usd(precio[1])+' por título',extracto:evidencia(precio)};
   const fin=/\bfinal prospectus supplement\b/i.exec(cab);
   return {estado:fin?'definitivo':'folleto',detalle,extracto:evidencia(monto||fin||oferta||precio)};
 }
 if(previo.estado==='precio' && !folleto && /estimated|assumed|hypothetical|illustrative|proposed|maximum/i.test(previo.extracto))return {estado:'indicio',extracto:previo.extracto};
 if(previo.estado==='sin' && /selling (?:stockholders|shareholders|securityholders)|resale by/i.test(p))return {estado:'indicio',detalle:'No se ha podido identificar al vendedor.'};
 return previo;
}

// Cada operación se analiza sin combinar bases de distintos documentos.
function dilucion71(texto, ficha){
 const t=texto.replace(/\s+/g,' ');
 const eventos=[];
 const salida={version:71,eventos};
 if(['tasas','reventa','preliminar','programa','folleto','definitivo','precio'].includes(ficha.estado)||/oferta mixta/i.test(ficha.detalle||''))return salida;
 const cantidad='([1-9]\\d{0,2}(?:,\\d{3})+|[1-9]\\d{0,14})';
 const fecha='((?:January|February|March|April|May|June|July|August|September|October|November|December) \\d{1,2}, \\d{4})';
 const clase='((?:class [a-z] )?(?:common stock|ordinary shares))';
 const emisor='(?:we|the company|the registrant)';
 const venta=new RegExp('\\bOn '+fecha+'(?: \\(the ["“]closing date["”]\\))?,? '+emisor+' (?:issued and sold|issued|(?:completed|closed|consummated) (?:an? |the |our |its )?(?:registered |direct |underwritten |public |follow-on ){0,4}offering of) (?:an aggregate of )?'+cantidad+' (?:newly issued |new )?shares of (?:our |its )?'+clase+'\\b','gi');
 const base=new RegExp('^Immediately (?:prior to|before) (?:the |this |such )(offering|issuance|transaction|sale|closing)(?: of (?:this|the) offering)?,? (?:there were |we had |the company had )?'+cantidad+' shares of (?:our |its )?'+clase+' (?:were |was )?(?:issued and )?outstanding[.]','i');
 const precio=/^ (?:at (?:a |an |the )?(?:public offering |purchase |offering |issue )?(?:price of )?|for )\$\s*(\d+(?:\.\d+)?) per share\b/i;
 const vistos=new Set();
 for(const m of t.matchAll(venta)){
   const dia=new Date(m[1]+' UTC');
   if(!Number.isFinite(+dia)||dia.toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'}).toLowerCase()!==m[1].toLowerCase())continue;
   const antes=t.slice(Math.max(0,m.index-240),m.index).split(/[.!?;] /).pop();
   const fin=m.index+m[0].length;
   const resto=t.slice(fin,fin+500);
   const frase=resto.split(/\.(?: |$)|[!?;]/)[0];
   if(/\b(?:if|assuming|hypothetical|unless|would|could|may|expected|proposed|subject to|not|conditional|pro forma|illustrative|treasury|selling stockholders|upon exercise|pre-funded|warrants?|in lieu|up to)\b/i.test(antes+' '+frase))continue;
   if(!/^(?:[.,;]|$| (?:at|for|in|to|pursuant|under|as|and)\b)/i.test(resto))continue;
   const n=Number(m[2].replace(/,/g,''));
   if(!Number.isSafeInteger(n))continue;
   const pr=precio.exec(resto);
   const precioUSD=pr&&Number(pr[1])>0&&Number.isFinite(+pr[1])?+pr[1]:null;
   const cola=resto.slice(pr?pr[0].length:0);
   const b=cola.startsWith('. ')?base.exec(cola.slice(2)):null;
   const a=b&&b[3].toLowerCase()===m[3].toLowerCase()?Number(b[2].replace(/,/g,'')):null;
   const anteriores=a&&Number.isSafeInteger(a+n)?a:null;
   const clave=[m[1],n,m[3].toLowerCase(),precioUSD,anteriores].join('|');
   if(vistos.has(clave))continue;
   vistos.add(clave);
   eventos.push({fecha:dia.toISOString().slice(0,10),clase:m[3],nuevas:n,precioUSD,anteriores,
     porcentaje:anteriores?100*n/(anteriores+n):null,
     extracto:t.slice(m.index,fin+(pr?.[0].length||0)+(b?2+b[0].length:Math.min(cola.length,95)))});
   if(eventos.length===5)break;
 }
 return salida;
}

// Consulta voluntaria por emisor. Solo se construyen rutas EDGAR a partir de identificadores validados.
async function buscar72(cik,ua,q){
 const desde=q.get('desde')||'';
 if(!/^\d{4}-\d\d-\d\d$/.test(desde)||!Number.isFinite(Date.parse(desde)))return responder({error:'Fecha inicial no válida.'},400);
 const issues=[],lista=[],vistas=new Set();
 const get=async url=>{
   const r=await fetch(url,{headers:{'User-Agent':ua,Accept:'application/json,text/html'},redirect:'manual'});
   if(!r.ok)throw Error('HTTP '+r.status);
   const doc=await textoAcotado(r);
   if(doc.error)throw Error('Archivo demasiado grande');
   return doc.texto;
 };
 const json=JSON.parse(await get('https://data.sec.gov/submissions/CIK'+String(cik).padStart(10,'0')+'.json'));
 const rec=json.filings?.recent;
 if(Number(json.cik)!==Number(cik)||!Array.isArray(rec?.form))throw Error('Historial SEC sin validar');
 const filas=[];
 for(let i=0;i<rec.form.length;i++){
   const form=rec.form[i],date=rec.filingDate[i],acc=rec.accessionNumber[i];
   if(!/^(?:424B[1-8]|[86]-K|10-[KQ]|20-F|40-F|RW|AW)(?:\/A)?$/.test(form)||!/^\d{4}-\d\d-\d\d$/.test(date)||date<desde||!/^\d{10}-\d\d-\d{6}$/.test(acc))continue;
   filas.push({form,date,acc,name:rec.primaryDocument[i],path:'/Archives/edgar/data/'+Number(cik)+'/'+acc.replace(/-/g,'')+'/'});
 }
 filas.sort((a,b)=>b.date.localeCompare(a.date));
 function incluir(r,name,form){
   if(!/^[a-z0-9_-][a-z0-9_.-]*\.(?:htm|html|txt)$/i.test(name))return;
   const url='https://www.sec.gov'+r.path+name;
   if(!vistas.has(url)){vistas.add(url);lista.push({url,form,date:r.date});}
 }
 const candidatos=filas.slice(0,20);
 for(const r of candidatos)incluir(r,r.name,r.form);
 const indices=candidatos.filter(r=>/^(?:424B|[86]-K)/.test(r.form)).sort((a,b)=>Number(/fee/i.test(b.name))-Number(/fee/i.test(a.name))||a.date.localeCompare(b.date));
 for(const r of indices.slice(0,3)){
   try{
     await new Promise(resolve=>setTimeout(resolve,220));
     const html=await get('https://www.sec.gov'+r.path+r.acc+'-index.html');
     let validas=0;
     for(const m of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
       const c=[...m[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(x=>x[1]);
       if(c.length<4)continue;
       const tipo=normalizar(c[3]).toUpperCase();
       if(!/^(?:424B[1-8]|EX-99(?:\.[0-9]+)?|EX-1\.1)$/.test(tipo))continue;
       const href=/href\s*=\s*["']([^"']+)/i.exec(c[2])?.[1]?.replace(/^\/ix(?:viewer\/doc\/action)?\?doc=/,'');
       if(!href?.startsWith(r.path))continue;
       validas++;incluir(r,href.slice(r.path.length),tipo);
     }
     if(!validas)issues.push('Sin anexos o folletos legibles en '+r.form+' del '+r.date);
   }catch{issues.push('Índice no disponible · '+r.form+' del '+r.date)}
 }
 if(indices.length>3||filas.length>20)issues.push('Se ha limitado el número de expedientes revisados.');
 return responder({lista,issues,desde,indices:Math.min(3,indices.length)});
}
// Comunicaciones retrospectivas con cifras expresadas en millones.
function cierresRedondeados(texto) {
  const frase = /\bOn\s+([A-Z][a-z]+\s+\d{1,2},\s*\d{4}),?\s+(?:the company|we|the registrant)\s+completed the (?:public |underwritten )?offering and sale of\s+(\d{1,4}(?:\.\d{1,4})?)\s+million shares of\s+(?:its |our )?(class [a-z] common stock|common stock|ordinary shares)\s+for net proceeds of\s+(?:approximately |about )?\$\s*(\d{1,5}(?:\.\d{1,4})?)\s+million(?=\s*[.;]|\s*$)/gi;
  const cierres = [];
  for (const m of texto.replace(/\s+/g,' ').matchAll(frase)) {
    const anterior = m.input.slice(Math.max(0,m.index-150),m.index).split(/[.!?;]\s*/).pop();
    if (/\b(if|assuming|hypothetical|illustrative|unless|pro forma)\b/i.test(anterior)) continue;
    const dia = new Date(m[1]+' UTC');
    if (!Number.isFinite(+dia) || dia.toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'}).toLowerCase() !== m[1].replace(/,\s*/,', ').toLowerCase()) continue;
    const cierre = {fecha:dia.toISOString().slice(0,10), clase:m[3].toLowerCase(), millones:m[2], netoMillones:m[4], extracto:m[0]};
    if (+m[2]>0 && +m[4]>0 && !cierres.some(c=>c.fecha===cierre.fecha && c.clase===cierre.clase && +c.millones===+cierre.millones && +c.netoMillones===+cierre.netoMillones)) cierres.push(cierre);
    if (cierres.length===5) break;
  }
  return cierres;
}
function datos72(t,ficha,info){
 const p=t.slice(0,8500).replace(/\s+/g,' ').replace(/(\d)\s*,\s*(?=\d{3}\b)/g,'$1,');
 const registro=/\b(?:registration|file)\s*(?:no\.?|number)\s*:?\s*(333-\d{4,9})\b/i.exec(p)?.[1]||null;
 const out={version:72,registro,oferta:null,emisiones:[],aviso:null};
 if(['tasas','reventa','programa'].includes(ficha.estado)||/oferta mixta/i.test(ficha.detalle||''))return out;
 const clase=/\b(?:class [a-z] )?(?:common stock|ordinary shares)\b/i;
 const unidades=m=>{const n=Number(m?.[1]?.replace(/,/g,''));return Number.isSafeInteger(n)&&n>0?n:null};
 const cuenta=/(?:^|\s)([1-9]\d{0,2}(?:,\d{3})+|[1-9]\d{0,14}) (?:newly issued )?shares of (?:its |our )?(?:class [a-z] )?(?:common stock|ordinary shares)\b/i;
 const precio=/(?:public offering price|offering price(?: to the public)?|price to (?:the )?public|purchase price)(?: per share)?(?: of| is| was|:)?\s*\$\s*(\d+(?:\.\d+)?)\s*(?:per share\b|(?=\$))/i;
 const visible=p.split(/table of contents/i)[0]||p;
 const fragmento=(s,m)=>s.slice(Math.max(0,m.index-50),m.index+m[0].length+90);
 const esFolleto=['preliminar','definitivo','precio','folleto'].includes(ficha.estado);
 const tramo=visible.slice(0,6500);
 const pr=precio.exec(tramo);
 const tit=cuenta.exec(tramo);
 const condicion=(s,m)=>m&&/\b(?:up to|option|maximum|proposed|estimated|assumed|hypothetical|illustrative|expected|additional|warrants?|if)\b/i.test(s.slice(Math.max(0,m.index-95),m.index).split(/\.\s/).pop());
 if(esFolleto){
   const precioUSD=ficha.estado==='precio'&&pr&&!condicion(tramo,pr)&&Number(pr[1])>0?Number(pr[1]):null;
   const nuevas=tit&&!condicion(tramo,tit)?unidades(tit):null;
   out.oferta={clase:(tit?.[0]||tramo).match(clase)?.[0]?.toLowerCase()||null,nuevas,precioUSD,extracto:[tit,pr].filter(Boolean).map(m=>fragmento(tramo,m)).join(' … ')||ficha.extracto};
 }
 if(esFolleto)return out;
 // Se exige una fecha de operación y una afirmación del emisor. No inferir el cierre de un precio.
 for(const e of info.eventos){
   if(/\b(?:assuming|hypothetical|subject to|if|conditional|would|expected to|treasury shares|unless)\b/i.test(e.extracto))continue;
   out.emisiones.push({...e,clase:e.clase.toLowerCase()});
 }
 const fecha=/\bOn ((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}),? (?:the company|we|the registrant) (?:issued and sold|closed|completed|consummated) (?:an? |the |our |its )?(?:(?:underwritten|registered|direct|public|follow-on|offering|of|sale|aggregate|total|an) ){0,9}([1-9][\d,]{0,20}) (?:newly issued )?shares of (?:its |our )?((?:class [a-z] )?(?:common stock|ordinary shares))\b/gi;
 for(const m of t.matchAll(fecha)){
   const dia=new Date(m[1]+' UTC');
   if(!Number.isFinite(+dia)||dia.toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'}).toLowerCase()!==m[1].toLowerCase())continue;
   const x=t.slice(m.index+m[0].length,m.index+m[0].length+280).split(/\.\s|[;!?]/)[0];
   const ant=t.slice(Math.max(0,m.index-200),m.index).split(/\.\s|[;!?]/).pop();
   if(/\b(?:if|assuming|pro forma|hypothetical|unless|would|could|may|expected|proposed|subject to|not|conditional|illustrative|treasury|selling stockholders|upon exercise|pre-funded|warrants?|in lieu|up to|option)\b/i.test(ant+' '+x))continue;
   const n=unidades([null,m[2]]);
   if(!n||!/^(?:\d{1,3}(?:,\d{3})+|\d+)$/.test(m[2]))continue;
   const precioM=/^ at (?:a |an |the )?(?:public offering |purchase |offering |issue )?(?:price of )?\$\s*(\d+(?:\.\d+)?) per share\b/i.exec(x);
   const e={fecha:dia.toISOString().slice(0,10),clase:m[3].toLowerCase(),nuevas:n,precioUSD:Number(precioM?.[1])||null,extracto:m[0]+x};
   if(!out.emisiones.some(v=>v.fecha===e.fecha&&v.clase===e.clase&&v.nuevas===n&&v.precioUSD===e.precioUSD)&&out.emisiones.length<5)out.emisiones.push(e);
 }
 return out;
}

export async function onRequestGet({request,env}){
 const q=new URL(request.url).searchParams;
 const sym=(q.get('symbol')||'').trim().toUpperCase(),raw=q.get('url')||'';
 if(!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(sym)||raw.length>350)return responder({error:'Parámetros no válidos.'},400);
 let u;try{u=new URL(raw);}catch{return responder({error:'Enlace SEC no válido.'},400);}
 const m=u.pathname.match(/^\/Archives\/edgar\/data\/([1-9]\d*)\/([0-9]{18})\/([A-Za-z0-9_.-]+)$/);
 if(u.protocol!=='https:'||u.hostname!=='www.sec.gov'||u.port||u.username||u.password||u.search||u.hash||!m||!/^.+\.(?:htm|html|txt)$/i.test(m[3]))return responder({error:'Solo se permiten documentos SEC HTML/TXT con ruta validada.'},400);
 const ua=String(env.SEC_USER_AGENT||'').trim();if(ua.length<12||!ua.includes('@'))return responder({error:'Falta configurar SEC_USER_AGENT en Cloudflare.'},503);
 try{
   const mapRes=await fetch('https://www.sec.gov/files/company_tickers.json',{headers:{'User-Agent':ua,'Accept':'application/json'},redirect:'manual'});
   if(!mapRes.ok)return responder({error:'No se pudo validar el ticker frente a SEC.'},502);
   const mapa=await mapRes.json();const reg=Object.values(mapa).find(v=>String(v?.ticker||'').toUpperCase()===sym);
   if(!reg||String(Number(m[1]))!==String(reg.cik_str))return responder({error:'El documento no coincide con el emisor consultado.'},400);
   if(q.get('modo')==='seguimiento72')return await buscar72(reg.cik_str,ua,q);
   const res=await fetch(u.href,{headers:{'User-Agent':ua,'Accept':'text/html,text/plain;q=0.9'},redirect:'manual'});
   if(!res.ok)return responder({error:'SEC no permite recuperar este documento ahora (HTTP '+res.status+'). Abrir enlace original.'},502);
   const ct=res.headers.get('content-type')||'';
   if(!/text\/|application\/octet-stream/i.test(ct))return responder({error:'El documento no es HTML ni texto; ábrelo en la SEC.'},415);
   const doc=await textoAcotado(res);if(doc.error)return responder({error:doc.error},doc.status);
   const texto=normalizar(doc.texto);const hallazgos=[];
   for(const [tema,exp] of TEMAS){let match,cnt=0;while((match=exp.exec(texto))&&cnt<3&&hallazgos.length<15){const start=Math.max(0,match.index-140),end=Math.min(texto.length,match.index+match[0].length+230);hallazgos.push({tema,extracto:(start?'…':'')+texto.slice(start,end)+(end<texto.length?'…':'')});cnt++;}}
   const financiacion68=detectarF68(texto);
   const financiacion69=detectar69(texto,financiacion68);
   const info=dilucion71(texto,financiacion69);
   const seguimiento72=datos72(texto,financiacion69,info);
   if(info.eventos.length&&!seguimiento72.emisiones.length&&financiacion69.estado==='cierre')financiacion69.estado='indicio';
   info.eventos=seguimiento72.emisiones;
   return responder({cierres73:cierresRedondeados(texto),seguimiento72,financiacion68,financiacion69,dilucion71:info,symbol:sym,url:u.href,formato:/\.txt$/i.test(m[3])?'TXT':'HTML',consultado:new Date().toISOString(),bytesAnalizados:doc.bytesAnalizados,truncado:false,hallazgos,pistasF53:pistasFinanciacionF53(texto),ofertasF63:ofertasF63(texto),indiciosF64:indiciosOperacionF64(texto),cierresDeclarados:cierresDeclaradosSEC(texto),clasificacionF65:clasificarContextosF65(texto),alcanceOfertasF63:'Búsqueda independiente de frases literales en el texto normalizado del documento leído; máximo 6 cantidades únicas. Un patrón puede omitir ofertas o encontrar cantidades de contexto. Contrastar original SEC.',cifrasF57:cifrasF57(texto),revisionF58:avisosRepeticionF58(cifrasF57(texto)),revisionF59:revisionDocumentoF59(texto),advertencia:'Búsqueda literal de términos en un único documento SEC, sin interpretación financiera ni revisión de anexos. Un resultado positivo no confirma acciones emitidas; uno negativo no descarta dilución. Abrir y contrastar el original.'});
 }catch(e){return responder({error:'Lectura SEC no disponible: '+String(e?.message||'fallo de conexión')},502);}
}

const limiteLectura = {
  error: 'El documento supera el límite de lectura de 2,5 MB. Consulta el original en la SEC.',
  status: 413
};
function entidades(s){return s.replace(/&#(x[0-9a-f]+|\d+);/gi,(_,n)=>{const c=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):parseInt(n,10);return c>=32&&c<=0x10ffff?String.fromCodePoint(c):' ';}).replace(/&(?:nbsp|amp|lt|gt|quot|apos|ndash|mdash);/gi,m=>({'&nbsp;':' ','&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&ndash;':'-','&mdash;':'-'}[m.toLowerCase()]||' '));}
function normalizar(html){return entidades(html.replace(/<(?:script|style|noscript|svg|head)\b[^>]*>[\s\S]*?<\/\s*(?:script|style|noscript|svg|head)\s*>/gi,' ').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ')).trim();}
async function textoAcotado(res){
 const size=Number(res.headers.get('content-length')||0);
 if(size>MAX_BYTES){
   await res.body?.cancel().catch(()=>{});
   return limiteLectura;
 }
 let total=0;const trozos=[];const reader=res.body?.getReader();
 if(!reader)return {error:'No se ha podido leer el documento',status:502};
 let truncado=false;
 try{while(true){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_BYTES){truncado=true;break;}trozos.push(value);}}
 finally{if(truncado)await reader.cancel().catch(()=>{});reader.releaseLock();}
 if(truncado)return limiteLectura;
 const data=new Uint8Array(total);let pos=0;for(const b of trozos){data.set(b,pos);pos+=b.length;}
 return {texto:new TextDecoder('utf-8',{fatal:false}).decode(data),bytesAnalizados:total,truncado:false};
}
const TEMAS=[
 ['oferta / registro',/\b(?:shelf registration|registration statement|prospectus supplement|public offering|registered direct offering|securities purchase agreement|underwritten offering|offering price)\b/gi],
 ['ATM / ventas en mercado',/\b(?:at.the.market|sales agreement|equity distribution agreement|distribution agent|sales agent)\b/gi],
 ['warrants / convertibles',/\b(?:warrants?|convertible (?:notes?|debt|securities)|exercise price|conversion price)\b/gi],
 ['emisión / acciones',/\b(?:shares issued|shares sold|issuance of shares|common stock|gross proceeds|net proceeds|shares outstanding)\b/gi],
 ['liquidez / financiación',/\b(?:going concern|liquidity|cash runway|working capital|additional financing|capital requirements)\b/gi]
];

// Fase 53: pistas de frases literales, nunca un sumatorio ni confirmación
// de ejecución. Cada resultado pertenece SOLO al documento consultado.
function pistasFinanciacionF53(texto){
 const patrones=[
  ['Oferta de acciones anunciada', /(?:we are offering|we offered|offering of|public offering of)\s.{0,100}?(?:[\d,]+)\s+shares/gi],
  ['Acciones declaradas como vendidas', /(?:sale of|sold|sales of)\s+(?:[\d,]+)\s+shares/gi],
  ['Ventas mediante ATM', /(?:[\d,]+)\s+shares.{0,85}?(?:at.the.market|ATM program)/gi],
  ['Precios de oferta por acción, incluidos supuestos', /\b(?:offering price|public offering price|price to public)\s*(?:of|at|is|was|:)?\s*\$\s*\d+(?:,\d{3})*(?:\.\d+)?\s*(?:per\s+(?:common\s+)?share|\/\s*share)\b/gi],
  ['Importes ATM o capacidad futura', /(?:up to an aggregate of|up to a total of|net proceeds of)\s+\$[\d,.]+\s*(?:million|billion)?/gi]
 ];
 const pistas=[],vistos=new Set();
 for(const [etiqueta,re] of patrones){
   let m,n=0;
   while((m=re.exec(texto))&&n<2&&pistas.length<10){
     const inicio=Math.max(0,m.index-100),fin=Math.min(texto.length,m.index+m[0].length+105);
     const extr=texto.slice(inicio,fin).trim();
     const clave=etiqueta+':'+m[0].toLowerCase().replace(/\s+/g,' ');
     if(vistos.has(clave))continue;
     vistos.add(clave);pistas.push({etiqueta,texto:(inicio?'…':'')+extr+(fin<texto.length?'…':'')});n++;
   }
 }
 return pistas;
}

// Fase 67: busqueda independiente y acotada de menciones de oferta
// en el texto normalizado del documento SEC leido. No reutiliza el limite
// de 8 cifras de cifrasF57. Un resultado es una mencion, NO ejecucion.
function ofertasF63(texto){
 const patrones=[
  {tipo:'Oferta anunciada',re:/\b(?:we are offering|we propose to offer|we offer|public offering of|underwritten offering of)\s+(\d[\d,]{2,})\s+shares\b/gi}
 ];
 const r=[],vistos=new Set();
 for(const p of patrones){let m,n=0;while((m=p.re.exec(texto))&&n<5&&r.length<6){
   const cantidad=m[1].replace(/,/g,'');
   if(!/^\d{3,13}$/.test(cantidad)||vistos.has(cantidad))continue;
   vistos.add(cantidad);n++;
   const a=Math.max(0,m.index-100),b=Math.min(texto.length,m.index+m[0].length+140);
   r.push({tipo:p.tipo,cantidad:m[1],fragmento:(a?'…':'')+texto.slice(a,b)+(b<texto.length?'…':'')});
 }}
 const capacidad=/\b(?:aggregate offering price of up to|up to)\s+\$\s*(\d+(?:,\d{3})*(?:\.\d+)?)(?:\s+(million|billion)\b)?\s+(?:of\s+(?:(?:class\s+[a-z]\s+)?common stock|ordinary shares)\b|from time to time\b)/gi;
 for(const m of texto.matchAll(capacidad)){
   if(r.length>=6)break;
   const valor='$'+m[1]+(m[2]?' '+m[2].toLowerCase():'')+' USD';
   const clave='capacidad|'+valor;
   if(vistos.has(clave))continue;
   vistos.add(clave);
   const a=Math.max(0,m.index-100),b=Math.min(texto.length,m.index+m[0].length+140);
   const antes=texto.slice(Math.max(0,m.index-180),m.index);
   const despues=texto.slice(m.index+m[0].length,m.index+m[0].length+850);
   const folletoBase=/\b(?:securities|units)\b.{0,120}\b(?:total|aggregate)\s+(?:offering price|value)\s+of\s*$/i.test(antes)
     && /^\s+under this prospectus\b/i.test(despues);
   const programaATM=/\b(?:aggregate offering price of up to|of\s+(?:(?:class\s+[a-z]\s+)?common stock|ordinary shares))\b/i.test(m[0])
     && /\bat[\s-]+the[\s-]+market\b/i.test(despues)
     && /\b(?:sales agreement|sales agent)\b/i.test(despues);
   const alcance=folletoBase?'folleto_base':programaATM?'programa_atm':null;
   r.push({tipo:'Capacidad anunciada',alcance,valor,fragmento:(a?'…':'')+texto.slice(a,b)+(b<texto.length?'…':'')});
 }
 return r;
}

// Fase 57: se extraen hasta 8 referencias cuantitativas POR DOCUMENTO. No se
// agregan ni convierten en una cifra de dilución. Los patrones son incompletos.
function cifrasF57(texto){
 const reglas=[
  {tipo:'Oferta anunciada',estado:'Presentación/oferta; ejecución no acreditada',re:/(?:we are offering|we propose to offer|public offering of)\s+([\d,]{3,})\s+shares\b/gi,valor:m=>m[1]+' acciones'},
  {tipo:'Venta declarada en texto',estado:'El texto afirma una venta; cotejar periodo, cierre y anexos',re:/(?:sold|sale of|sales of)\s+([\d,]{3,})\s+shares\b/gi,valor:m=>m[1]+' acciones'},
  {tipo:'Importe obtenido declarado',estado:'El texto menciona ingresos; verificar si son netos, brutos o estimados',re:/(?:net proceeds (?:from|of)|gross proceeds (?:from|of))\s+.{0,35}?\$([\d,.]+)\s*(million|billion)?\b/gi,valor:m=>'$'+m[1]+' '+(m[2]||'USD (escala no indicada)')},
  {tipo:'Capacidad o importe máximo',estado:'Límite o capacidad anunciada; no es financiación ejecutada',re:/up to (?:an aggregate of|a total of|approximately)\s+\$([\d,.]+)\s*(million|billion)?\b/gi,valor:m=>'$'+m[1]+' '+(m[2]||'USD (escala no indicada)')},
  {tipo:'Precio público de oferta',estado:'Precio citado; no valida suscripción ni ejecución',re:/\b(?:(assumed|hypothetical|illustrative|estimated)\s+)?(?:public offering price|offering price|price to public)\s*(?:of|at|is|was|:)?\s*\$\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:per\s+(?:common\s+)?share|\/\s*share)\b/gi,valor:m=>'$'+m[2]+' / acción',tipoSiSupuesto:'Supuesto de cálculo de la oferta'},
  {tipo:'Cotización de referencia',estado:'Precio histórico de mercado citado en el documento',re:/\b(?:last reported (?:sale|closing) price|closing price(?=\s+of\s+(?:(?:our|the)\s+)?(?:common stock|ordinary shares)\b))\b[^.!?;$]{0,180}\$\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(?:per\s+share|\/\s*share)\b/gi,valor:m=>'$'+m[1]+' / acción'}
 ];
 const encontrados=[],vistos=new Set();
 for(const r of reglas){let m,n=0;while((m=r.re.exec(texto))&&n<2&&encontrados.length<8){
   const key=r.tipo+':'+m[0].toLowerCase().replace(/\s+/g,' ');
   if(vistos.has(key))continue;vistos.add(key);n++;
   const desde=Math.max(0,m.index-85),hasta=Math.min(texto.length,m.index+m[0].length+115);
   const supuesto=Boolean(r.tipoSiSupuesto&&m[1]);
   encontrados.push({tipo:supuesto?r.tipoSiSupuesto:r.tipo,estado:supuesto?'Precio ilustrativo usado para estimar la oferta':r.estado,valor:r.valor(m),fragmento:(desde?'…':'')+texto.slice(desde,hasta)+(hasta<texto.length?'…':'')});
 }}return encontrados;
}


// Fase 59: detecta coincidencias textuales de importes dentro del documento
// consultado. No compara documentos diferentes ni infiere identidad de operaciones.
function avisosRepeticionF58(cifras){
 const grupos=new Map();
 const claveValor=c=>String(c.valor||'').toLowerCase().replace(/\s+/g,' ').trim();
 for(let i=0;i<cifras.length;i++){
   const c=cifras[i];const v=claveValor(c);
   if(!v)continue;
   const unidades=/acciones/.test(v)?'acciones':/\//.test(v)?'precio':'importe';
   const k=unidades+'|'+v;
   if(!grupos.has(k))grupos.set(k,[]);
   grupos.get(k).push({indice:i+1,tipo:c.tipo});
 }
 const repetidos=[...grupos.entries()].filter(([,g])=>g.length>1).map(([k,g])=>({
   valor:k.split('|').slice(1).join('|'),apariciones:g.length,
   referencias:g.map(x=>x.indice),tipos:[...new Set(g.map(x=>x.tipo))],
   interpretacion:'Posible repetición de una cuantía en este documento. NO sumar ni suponer que sean operaciones diferentes o iguales.'
 }));
 return {repetidos,
   alcance:'Solo este documento SEC, con un máximo de ocho referencias extraídas; no identifica solapamientos entre documentos.',
   periodos:'No verificado: las fechas de operaciones y los periodos de venta no se validan automáticamente. La fecha de presentación NO equivale a la fecha de ejecución.',
   regla:'No agregar acciones ofrecidas, ventas declaradas ni capacidad financiera; comprobar expedientes originales y anexos.'};
}

// Fase 59: etiqueta DESCRIPTIVA del propio documento. No verifica ejecución
// ni enlaza automáticamente operaciones entre distintos expedientes SEC.
function revisionDocumentoF59(texto){
 const inicio=String(texto||'').slice(0,25000);
 const preliminar=/preliminary prospectus|subject to completion|not an offer to sell/i.test(inicio);
 const prospecto=/prospectus supplement/i.test(inicio);
 const etiqueta=preliminar?'Contiene indicios de folleto preliminar':prospecto?'Contiene un suplemento de folleto':'Tipo de documento pendiente de interpretación';
 return {etiqueta, advertencia:'Clasificación literal parcial: no prueba que el documento sea definitivo ni que se haya completado una emisión. Contrastar encabezado, anexos y comunicaciones posteriores.'};
}


// Fase 67: frases documentales clasificadas; NO verifica el cierre, la fecha
// efectiva, las acciones nuevas ni su correspondencia con otros documentos.
function indiciosOperacionF64(texto){
 const reglas=[
  {tipo:'Cierre o liquidación declarados',pat:/\b(?:the offering (?:was|has been) completed|we (?:completed|closed|consummated) (?:the|our) offering|closing of (?:the|our) offering|settlement (?:occurred|date)|the offering closed)\b/gi,estado:'Frase compatible con cierre; validar sujeto, contexto y fecha efectiva'},
  {tipo:'Entrega futura o condicionada',pat:/\b(?:expect(?:s|ed)? to deliver|expected to close|anticipate(?:d)? to close|subject to (?:customary )?closing conditions|will be delivered|expected settlement|subject to completion)\b/gi,estado:'Previsión o condición; NO confirma ejecución'},
  {tipo:'Venta de acciones declarada',pat:/\b(?:we sold\s+[\d,]+\s+shares|sold an aggregate of\s+[\d,]+\s+shares|proceeds from the sale of\s+[\d,]+\s+shares|completed the sale of\s+[\d,]+\s+shares)\b/gi,estado:'Declaración histórica; cotejar periodo, operación y posibles repeticiones'},
  {tipo:'Ingresos por emisión o venta',pat:/\b(?:net proceeds (?:from|of)|gross proceeds (?:from|of)|received net proceeds of|received gross proceeds of)\b/gi,estado:'Mención económica; verificar si son ingresos efectivamente recibidos, previstos o estimados'}
 ];
 const hallazgos=[],visto=new Set();
 for(const regla of reglas){let match,n=0;while((match=regla.pat.exec(texto))&&n<3&&hallazgos.length<12){
  const a=Math.max(0,match.index-130),b=Math.min(texto.length,match.index+match[0].length+220);
  const fragmento=(a?'…':'')+texto.slice(a,b)+(b<texto.length?'…':'');
  const clave=regla.tipo+'|'+match[0].toLowerCase().replace(/\s+/g,' ');
  if(visto.has(clave))continue;visto.add(clave);n++;
  hallazgos.push({tipo:regla.tipo,estado:regla.estado,fragmento});
 }}
 return {hallazgos,limite:'Máximo 12 fragmentos encontrados en un único documento, sin lectura de anexos ni reconciliación de operaciones. La ausencia de frases no demuestra ausencia de ejecución.',confirmacionAutomatica:false};
}


// Fase 67: clasificación conservadora de indicios textuales, no verificación contable.
// Cada evidencia se refiere a ESTE documento; ninguna se consolida con otro expediente.
function clasificarContextosF65(texto){
 const t=String(texto||'');
 const reglas=[
  {estado:'Venta pasada declarada',categoria:'Ventas históricas y cobros declarados',
   patron:/\b(?:net proceeds from the sale of\s+[\d,]+\s+shares|we sold\s+[\d,]+\s+shares|sold an aggregate of\s+[\d,]+\s+shares|received (?:net|gross) proceeds of\s+\$?[\d,.]+\s*(?:million|billion)?|proceeds from (?:shares|sales) (?:sold|completed) during the (?:three|six|nine) months)\b/gi,
   motivo:'El emisor utiliza lenguaje de venta o ingresos pasados. La fecha, el importe neto y las acciones aún requieren contraste en el informe financiero.'},
  {estado:'Oferta futura o prevista',categoria:'Ofertas, destino previsto y entrega futura',
   patron:/\b(?:we are offering\s+[\d,]+\s+shares|we intend to use the net proceeds|we expect to receive (?:net|gross) proceeds|estimated (?:net|gross) proceeds|the underwriters expect to deliver|expect to deliver the shares|subject to (?:customary )?closing conditions|we may offer and sell)\b/gi,
   motivo:'Lenguaje de oferta o previsión. No demuestra que las acciones se hayan colocado ni que el emisor haya cobrado.'},
  {estado:'Pendiente de comprobar',categoria:'Menciones económicas sin ejecución acreditada',
   patron:/\b(?:preliminary cash balance|cash and cash equivalents|gross proceeds|net proceeds|offering price|shares to be issued|up to an aggregate of|closing of the offering)\b/gi,
   motivo:'La mención aislada no permite establecer si es saldo total, estimación, capacidad o ingreso cobrado.'}
 ];
 const evidencias=[],visto=new Set(),zonasClasificadas=[];
 for(const regla of reglas){
   let m,cuenta=0;
   while((m=regla.patron.exec(t))!==null&&cuenta<4&&evidencias.length<12){
     const antes=t.slice(Math.max(0,m.index-165),m.index);
     const despues=t.slice(m.index+m[0].length,Math.min(t.length,m.index+m[0].length+240));
     const fragmento=(m.index>165?'…':'')+antes+m[0]+despues+(m.index+m[0].length+240<t.length?'…':'');
     const clave=regla.estado+'|'+m[0].replace(/\s+/g,' ').toLowerCase();
     if(visto.has(clave))continue;
     if(regla.estado==='Pendiente de comprobar'&&zonasClasificadas.some(z=>m.index>=z.a-15&&m.index<z.b+15))continue;
     // Never report generic 'net proceeds' as historical sale: generics stay pending.
     visto.add(clave);cuenta++;zonasClasificadas.push({a:m.index,b:m.index+m[0].length});
     evidencias.push({estado:regla.estado,categoria:regla.categoria,coincidencia:m[0],fragmento,motivo:regla.motivo});
   }
 }
 return {evidencias,verificacion:'NINGUNA operación está verificada automáticamente. Resultados de coincidencia textual en un único documento SEC; comprobar contexto, anexos, fechas, acciones en circulación y duplicidades.',limite:'Máximo 4 citas por categoría y 12 en total. Ausencia de coincidencias no implica ausencia de emisión.',aptoParaCalcularDilucion:false};
}

// Reconoce cierres fechados y vincula solo las cifras del mismo pasaje.
function cierresDeclaradosSEC(texto){
 const cierres=[];
 const patron=/\bOn ((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4})\s*\(the\s+["“]Closing Date["”]\),\s*((?:[^.!?;$]|\.(?=,|\s*\()){1,180}?)\s+(?:consummated|closed|completed)\s+(?:a|the|its)\s+registered direct offering(?:\s*\(the\s+["“]Offering["”]\))?\s+of\s+(?:an aggregate of\s+)?(\d+(?:,\d{3})*)\s+shares\b/gi;
 for(const m of texto.matchAll(patron)){
   if(/\b(?:if|unless|would|could|might|expected|scheduled|not|never)\b/i.test(m[2]))continue;
   const desde=m.index+m[0].length;
   const resto=texto.slice(desde,desde+650);
   // El par value puede contener decimales. El precio debe abrir la oración siguiente.
   const precio=/^(?:[^.!?;]|\.(?=\d)){0,280}\.(?!\d)\s+The price for each share was\s+\$\s*(\d+(?:,\d{3})*(?:\.\d+)?)(?=\.(?!\d)|$)/i.exec(resto);
   const finPrecio=precio?precio[0].length:0;
   const bruto=/^\.\s+The Company received (?:aggregate\s+)?gross proceeds from (?:the|this) offering of\s+(approximately\s+)?\$\s*(\d+(?:,\d{3})*(?:\.\d+)?)(?:\s+(million|billion)\b)?(?=[\s,.]|$)/i.exec(resto.slice(finPrecio));
   const fin=desde+finPrecio+(bruto?.[0].length||0);
   cierres.push({
     fecha:m[1],acciones:m[3],precio:precio?.[1]||null,
     bruto:bruto?{importe:bruto[2],escala:bruto[3]?.toLowerCase()||null,aproximado:Boolean(bruto[1])}:null,
     fragmento:texto.slice(m.index,fin)
   });
   if(cierres.length===3)break;
 }
 return cierres;
}

// Un encabezado del índice no identifica al vendedor.
function vendedor70(t){
 const corte=t.search(/\btable of contents\b(?=.{0,220}\b(?:page|prospectus|summary|risk factors)\b)|\buse of proceeds\s+(?:s-)?\d+\s+selling (?:stockholders|shareholders|securityholders)\b/i);
 const portada=corte>200?t.slice(0,corte):t;
 const patron=/\b(?:selling (?:stockholders?|shareholders?|securityholders?)(?: named (?:herein|below))? (?:are offering|is offering|may (?:offer|sell)|will (?:offer|sell))\b|(?:resale|offered|sold) by (?:the |our )?(?:selling )?(?:stockholders?|shareholders?|securityholders?)\b|we (?:will not|do not) receive any proceeds (?:from|of) (?:the |any )?(?:sale|resale|offering)\b)/gi;
 for(const m of portada.matchAll(patron)){
   const antes=portada.slice(Math.max(0,m.index-100),m.index).split(/[.!?;]/).pop();
   if(!/\b(?:not|no|never|if|unless|neither)\b/i.test(antes))return m;
 }
 return null;
}
function detectarF68(texto){
 const t=texto.replace(/\s+/g,' ').trim();
 const portada=t.slice(0,6500);
 const pre=/\b(?:preliminary prospectus supplement|subject to completion)\b/i.exec(portada);
 const equity=/\b(?:common stock|ordinary shares|common shares|class [a-z] shares|american depositary shares)\b/i;
 const propuesta=/\b(?:we are offering|we offer for sale|the company is offering)\b.{0,220}?\b(?:shares|common stock|ADSs)\b/i.exec(portada);
 const importe=/\$\s*(\d{1,3}(?:,\d{3}){2,}|\d{7,}|\d+(?:\.\d+)?\s+(?:million|billion))\s+(?:(?:[a-z0-9.,&-]+ ){0,7})?(?:shares of (?:class [a-z] )?common stock|ordinary shares|common shares|american depositary shares)\b/i.exec(portada);
 const reventa=vendedor70(portada);
 const resultado=(estado,m,detalle='')=>({estado,detalle,extracto:m?t.slice(Math.max(0,m.index-55),m.index+m[0].length+85):''});
 if(pre && propuesta && equity.test(portada) && !reventa)
   return resultado('preliminar',importe||propuesta,importe?'Importe de portada · $'+importe[1]:'');
 const cautela=/\b(?:if|unless|never|not|failed|expected|expects|may|might|would|could|will|subject to|anticipated|proposed|assuming|hypothetical|pending|upon|option to)\b/i;
 function buscar(re,limite=t){
   for(const m of limite.matchAll(re)){
     const antes=t.slice(Math.max(0,m.index-250),m.index).split(/[!?;]|\.\s+/).pop();
     if(!cautela.test(antes+' '+m[0]))return m;
   }
 }
 const cierre=buscar(/\b(?:we|the company|the registrant)\s+(?:have |has )?(?:closed|completed|consummated)\s+(?:our |a |the |its )?(?:underwritten |registered |direct |public |follow-on ){0,4}offering of (?:an aggregate of )?[\d,]+(?:\.\d+)?(?: million)? shares of (?:our |its )?(?:class [a-z] )?(?:common stock|ordinary shares)\b|\b(?:we|the company|the registrant) (?:have |has )?issued and sold (?:an aggregate of )?[\d,]+(?:\.\d+)?(?: million)? shares of (?:our |its )?(?:class [a-z] )?common stock\b/gi);
 if(cierre && !pre && !reventa)return resultado('cierre',cierre);
 if(reventa)return resultado('reventa',reventa);
 const precio=buscar(/\b(?:public offering price|offering price to the public|price to (?:the )?public)(?: per share)?(?: of| is| was|:)?\s*\$\s*\d+(?:\.\d+)?\s*(?:per (?:share|ADS)\b|(?=\$))/gi,portada);
 if(!pre && precio && equity.test(portada) && (propuesta||/prospectus supplement|pricing of/i.test(portada)))
   return resultado('precio',precio);
 if(pre||propuesta||importe)return resultado('indicio',propuesta||importe||pre);
 const pista=/\b(?:at.the.market (?:sales|offering)|registered direct offering|public offering of|equity distribution agreement|issued and sold|offering of shares)\b/i.exec(t);
 if(!pista && (t.length<250 || !/[a-z]{3,}\s+[a-z]{3,}/i.test(t)))return resultado('insuficiente');
 return pista?resultado('indicio',pista):resultado('sin');
}

// La evidencia se limita al documento consultado. El nombre del formulario no prueba un cierre.
function detectar69(texto,previo){
 const p=texto.slice(0,20000).replace(/\s+/g,' ').replace(/\s+([,.])\s*(?=\d)/g,'$1').replace(/([,.]) +(?=\d)/g,'$1').trim();
 const cab=p.slice(0,2200);
 const evidencia=m=>m?p.slice(Math.max(0,m.index-45),m.index+m[0].length+65):'';
 const usd=v=>v.replace(/,/g,'').split('.')[0].replace(/\B(?=(\d{3})+(?!\d))/g,'.')+(v.includes('.')?','+v.split('.')[1]:'')+' USD';
 const anexo=/calculation of (?:filing|registration) fee(?: tables?)?/i.exec(cab);
 if(anexo && /exhibit\s*107\b|net fee due|amount of registration fee/i.test(p) && !/we are offering/i.test(cab)){
   const total=/total offering amounts?\s*:?\s*\$\s*([\d,]+(?:\.\d+)?)(?![\d,])/i.exec(p);
   return {estado:'tasas',detalle:(total?'Base de cálculo de la tasa · '+usd(total[1])+'. ':'')+'Este anexo no acredita una venta. No sumes su importe al del folleto.',extracto:evidencia(total||anexo)};
 }
 const pre=/preliminary prospectus supplement|subject to completion/i.exec(p.slice(0,3500));
 const oferta=/\b(?:we are offering|the company is offering|we hereby offer)\b.{0,220}?\b(?:shares|common stock|ADSs)\b/i.exec(p);
 const acciones=/\b(?:common stock|ordinary shares|american depositary shares|common shares)\b/i.test(p);
 const folleto=/prospectus supplement/i.test(cab);
 const reventa=vendedor70(p.slice(0,6500));
 if(reventa && oferta && oferta.index<3500)return {estado:'indicio',detalle:'Posible oferta mixta. Comprueba qué acciones ofrece la empresa y cuáles los accionistas.',extracto:evidencia(oferta)+' … '+evidencia(reventa)};
 if(reventa)return {estado:'reventa',extracto:evidencia(reventa)};
 const monto=/\$\s*((?:\d{1,3}(?:,\d{3})+|\d{5,})(?:\.\d+)?|\d+(?:\.\d+)?\s+(?:million|billion))\s+(?:[a-z0-9.,&®-]+ ){0,8}(?:shares of (?:class [a-z] )?common stock|ordinary shares|common shares|american depositary shares)\b/i.exec(p.slice(0,4500));
 const precio=/\b(?:public offering price|offering price(?: to the public)?|price to (?:the )?public)(?: per (?:share|ADS))?(?: of| is| was|:)?\s*\$\s*(\d+(?:\.\d+)?)\s*(?:per (?:share|ADS)\b|(?=\$))/i.exec(p.slice(0,6500));
 const atm=/at.the.market (?:offering|sales)|sales agreement.{0,120}from time to time/i.test(p.slice(0,4200));
 if(folleto && acciones && atm)return {estado:'programa',extracto:evidencia(/at.the.market|sales agreement/i.exec(p))};
 if(folleto && acciones && (oferta||monto||precio)){
   let detalle='';
   if(monto){
     const n=monto[1].split(' ');
     detalle='Importe de portada · '+(n.length===1?usd(n[0]):n[0].replace('.',',')+(/^million$/i.test(n[1])?' millones':' mil millones')+' de USD');
   }
   if(pre)return {estado:'preliminar',detalle,extracto:[pre,monto,oferta].filter(Boolean).map(evidencia).join(' … ')};
   if(precio && Number(precio[1])>0 && !/estimated|assumed|hypothetical|illustrative|proposed|maximum/i.test(p.slice(Math.max(0,precio.index-65),precio.index)))
     return {estado:'precio',detalle:'Precio de oferta · '+usd(precio[1])+' por título',extracto:evidencia(precio)};
   const fin=/\bfinal prospectus supplement\b/i.exec(cab);
   return {estado:fin?'definitivo':'folleto',detalle,extracto:evidencia(monto||fin||oferta||precio)};
 }
 if(previo.estado==='precio' && !folleto && /estimated|assumed|hypothetical|illustrative|proposed|maximum/i.test(previo.extracto))return {estado:'indicio',extracto:previo.extracto};
 if(previo.estado==='sin' && /selling (?:stockholders|shareholders|securityholders)|resale by/i.test(p))return {estado:'indicio',detalle:'No se ha podido identificar al vendedor.'};
 return previo;
}

// Cada operación se analiza sin combinar bases de distintos documentos.
function dilucion71(texto, ficha){
 const t=texto.replace(/\s+/g,' ');
 const eventos=[];
 const salida={version:71,eventos};
 if(['tasas','reventa','preliminar','programa','folleto','definitivo','precio'].includes(ficha.estado)||/oferta mixta/i.test(ficha.detalle||''))return salida;
 const cantidad='([1-9]\\d{0,2}(?:,\\d{3})+|[1-9]\\d{0,14})';
 const fecha='((?:January|February|March|April|May|June|July|August|September|October|November|December) \\d{1,2}, \\d{4})';
 const clase='((?:class [a-z] )?(?:common stock|ordinary shares))';
 const emisor='(?:we|the company|the registrant)';
 const venta=new RegExp('\\bOn '+fecha+'(?: \\(the ["“]closing date["”]\\))?,? '+emisor+' (?:issued and sold|issued|(?:completed|closed|consummated) (?:an? |the |our |its )?(?:registered |direct |underwritten |public |follow-on ){0,4}offering of) (?:an aggregate of )?'+cantidad+' (?:newly issued |new )?shares of (?:our |its )?'+clase+'\\b','gi');
 const base=new RegExp('^Immediately (?:prior to|before) (?:the |this |such )(offering|issuance|transaction|sale|closing)(?: of (?:this|the) offering)?,? (?:there were |we had |the company had )?'+cantidad+' shares of (?:our |its )?'+clase+' (?:were |was )?(?:issued and )?outstanding[.]','i');
 const precio=/^ (?:at (?:a |an |the )?(?:public offering |purchase |offering |issue )?(?:price of )?|for )\$\s*(\d+(?:\.\d+)?) per share\b/i;
 const vistos=new Set();
 for(const m of t.matchAll(venta)){
   const dia=new Date(m[1]+' UTC');
   if(!Number.isFinite(+dia)||dia.toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'}).toLowerCase()!==m[1].toLowerCase())continue;
   const antes=t.slice(Math.max(0,m.index-240),m.index).split(/[.!?;] /).pop();
   const fin=m.index+m[0].length;
   const resto=t.slice(fin,fin+500);
   const frase=resto.split(/\.(?: |$)|[!?;]/)[0];
   if(/\b(?:if|assuming|hypothetical|unless|would|could|may|expected|proposed|subject to|not|conditional|pro forma|illustrative|treasury|selling stockholders|upon exercise|pre-funded|warrants?|in lieu|up to)\b/i.test(antes+' '+frase))continue;
   if(!/^(?:[.,;]|$| (?:at|for|in|to|pursuant|under|as|and)\b)/i.test(resto))continue;
   const n=Number(m[2].replace(/,/g,''));
   if(!Number.isSafeInteger(n))continue;
   const pr=precio.exec(resto);
   const precioUSD=pr&&Number(pr[1])>0&&Number.isFinite(+pr[1])?+pr[1]:null;
   const cola=resto.slice(pr?pr[0].length:0);
   const b=cola.startsWith('. ')?base.exec(cola.slice(2)):null;
   const a=b&&b[3].toLowerCase()===m[3].toLowerCase()?Number(b[2].replace(/,/g,'')):null;
   const anteriores=a&&Number.isSafeInteger(a+n)?a:null;
   const clave=[m[1],n,m[3].toLowerCase(),precioUSD,anteriores].join('|');
   if(vistos.has(clave))continue;
   vistos.add(clave);
   eventos.push({fecha:dia.toISOString().slice(0,10),clase:m[3],nuevas:n,precioUSD,anteriores,
     porcentaje:anteriores?100*n/(anteriores+n):null,
     extracto:t.slice(m.index,fin+(pr?.[0].length||0)+(b?2+b[0].length:Math.min(cola.length,95)))});
   if(eventos.length===5)break;
 }
 return salida;
}

// Consulta voluntaria por emisor. Solo se construyen rutas EDGAR a partir de identificadores validados.
async function buscar72(cik,ua,q){
 const desde=q.get('desde')||'';
 if(!/^\d{4}-\d\d-\d\d$/.test(desde)||!Number.isFinite(Date.parse(desde)))return responder({error:'Fecha inicial no válida.'},400);
 const issues=[],lista=[],vistas=new Set();
 const get=async url=>{
   const r=await fetch(url,{headers:{'User-Agent':ua,Accept:'application/json,text/html'},redirect:'manual'});
   if(!r.ok)throw Error('HTTP '+r.status);
   const doc=await textoAcotado(r);
   if(doc.error)throw Error('Archivo demasiado grande');
   return doc.texto;
 };
 const json=JSON.parse(await get('https://data.sec.gov/submissions/CIK'+String(cik).padStart(10,'0')+'.json'));
 const rec=json.filings?.recent;
 if(Number(json.cik)!==Number(cik)||!Array.isArray(rec?.form))throw Error('Historial SEC sin validar');
 const filas=[];
 for(let i=0;i<rec.form.length;i++){
   const form=rec.form[i],date=rec.filingDate[i],acc=rec.accessionNumber[i];
   if(!/^(?:424B[1-8]|[86]-K|10-[KQ]|20-F|40-F|RW|AW)(?:\/A)?$/.test(form)||!/^\d{4}-\d\d-\d\d$/.test(date)||date<desde||!/^\d{10}-\d\d-\d{6}$/.test(acc))continue;
   filas.push({form,date,acc,name:rec.primaryDocument[i],path:'/Archives/edgar/data/'+Number(cik)+'/'+acc.replace(/-/g,'')+'/'});
 }
 filas.sort((a,b)=>b.date.localeCompare(a.date));
 function incluir(r,name,form){
   if(!/^[a-z0-9_-][a-z0-9_.-]*\.(?:htm|html|txt)$/i.test(name))return;
   const url='https://www.sec.gov'+r.path+name;
   if(!vistas.has(url)){vistas.add(url);lista.push({url,form,date:r.date});}
 }
 const candidatos=filas.slice(0,20);
 for(const r of candidatos)incluir(r,r.name,r.form);
 const indices=candidatos.filter(r=>/^(?:424B|[86]-K)/.test(r.form)).sort((a,b)=>Number(/fee/i.test(b.name))-Number(/fee/i.test(a.name))||a.date.localeCompare(b.date));
 for(const r of indices.slice(0,3)){
   try{
     await new Promise(resolve=>setTimeout(resolve,220));
     const html=await get('https://www.sec.gov'+r.path+r.acc+'-index.html');
     let validas=0;
     for(const m of html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
       const c=[...m[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(x=>x[1]);
       if(c.length<4)continue;
       const tipo=normalizar(c[3]).toUpperCase();
       if(!/^(?:424B[1-8]|EX-99(?:\.[0-9]+)?|EX-1\.1)$/.test(tipo))continue;
       const href=/href\s*=\s*["']([^"']+)/i.exec(c[2])?.[1]?.replace(/^\/ix(?:viewer\/doc\/action)?\?doc=/,'');
       if(!href?.startsWith(r.path))continue;
       validas++;incluir(r,href.slice(r.path.length),tipo);
     }
     if(!validas)issues.push('Sin anexos o folletos legibles en '+r.form+' del '+r.date);
   }catch{issues.push('Índice no disponible · '+r.form+' del '+r.date)}
 }
 if(indices.length>3||filas.length>20)issues.push('Se ha limitado el número de expedientes revisados.');
 return responder({lista,issues,desde,indices:Math.min(3,indices.length)});
}
// Comunicaciones retrospectivas con cifras expresadas en millones.
function cierresRedondeados(texto) {
  const frase = /\bOn\s+([A-Z][a-z]+\s+\d{1,2},\s*\d{4}),?\s+(?:the company|we|the registrant)\s+completed the (?:public |underwritten )?offering and sale of\s+(\d{1,4}(?:\.\d{1,4})?)\s+million shares of\s+(?:its |our )?(class [a-z] common stock|common stock|ordinary shares)\s+for net proceeds of\s+(?:approximately |about )?\$\s*(\d{1,5}(?:\.\d{1,4})?)\s+million(?=\s*[.;]|\s*$)/gi;
  const cierres = [];
  for (const m of texto.replace(/\s+/g,' ').matchAll(frase)) {
    const anterior = m.input.slice(Math.max(0,m.index-150),m.index).split(/[.!?;]\s*/).pop();
    if (/\b(if|assuming|hypothetical|illustrative|unless|pro forma)\b/i.test(anterior)) continue;
    const dia = new Date(m[1]+' UTC');
    if (!Number.isFinite(+dia) || dia.toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'}).toLowerCase() !== m[1].replace(/,\s*/,', ').toLowerCase()) continue;
    const cierre = {fecha:dia.toISOString().slice(0,10), clase:m[3].toLowerCase(), millones:m[2], netoMillones:m[4], extracto:m[0]};
    if (+m[2]>0 && +m[4]>0 && !cierres.some(c=>c.fecha===cierre.fecha && c.clase===cierre.clase && +c.millones===+cierre.millones && +c.netoMillones===+cierre.netoMillones)) cierres.push(cierre);
    if (cierres.length===5) break;
  }
  return cierres;
}
function datos72(t,ficha,info){
 const p=t.slice(0,8500).replace(/\s+/g,' ').replace(/(\d)\s*,\s*(?=\d{3}\b)/g,'$1,');
 const registro=/\b(?:registration|file)\s*(?:no\.?|number)\s*:?\s*(333-\d{4,9})\b/i.exec(p)?.[1]||null;
 const out={version:72,registro,oferta:null,emisiones:[],aviso:null};
 if(['tasas','reventa','programa'].includes(ficha.estado)||/oferta mixta/i.test(ficha.detalle||''))return out;
 const clase=/\b(?:class [a-z] )?(?:common stock|ordinary shares)\b/i;
 const unidades=m=>{const n=Number(m?.[1]?.replace(/,/g,''));return Number.isSafeInteger(n)&&n>0?n:null};
 const cuenta=/(?:^|\s)([1-9]\d{0,2}(?:,\d{3})+|[1-9]\d{0,14}) (?:newly issued )?shares of (?:its |our )?(?:class [a-z] )?(?:common stock|ordinary shares)\b/i;
 const precio=/(?:public offering price|offering price(?: to the public)?|price to (?:the )?public|purchase price)(?: per share)?(?: of| is| was|:)?\s*\$\s*(\d+(?:\.\d+)?)\s*(?:per share\b|(?=\$))/i;
 const visible=p.split(/table of contents/i)[0]||p;
 const fragmento=(s,m)=>s.slice(Math.max(0,m.index-50),m.index+m[0].length+90);
 const esFolleto=['preliminar','definitivo','precio','folleto'].includes(ficha.estado);
 const tramo=visible.slice(0,6500);
 const pr=precio.exec(tramo);
 const tit=cuenta.exec(tramo);
 const condicion=(s,m)=>m&&/\b(?:up to|option|maximum|proposed|estimated|assumed|hypothetical|illustrative|expected|additional|warrants?|if)\b/i.test(s.slice(Math.max(0,m.index-95),m.index).split(/\.\s/).pop());
 if(esFolleto){
   const precioUSD=ficha.estado==='precio'&&pr&&!condicion(tramo,pr)&&Number(pr[1])>0?Number(pr[1]):null;
   const nuevas=tit&&!condicion(tramo,tit)?unidades(tit):null;
   out.oferta={clase:(tit?.[0]||tramo).match(clase)?.[0]?.toLowerCase()||null,nuevas,precioUSD,extracto:[tit,pr].filter(Boolean).map(m=>fragmento(tramo,m)).join(' … ')||ficha.extracto};
 }
 if(esFolleto)return out;
 // Se exige una fecha de operación y una afirmación del emisor. No inferir el cierre de un precio.
 for(const e of info.eventos){
   if(/\b(?:assuming|hypothetical|subject to|if|conditional|would|expected to|treasury shares|unless)\b/i.test(e.extracto))continue;
   out.emisiones.push({...e,clase:e.clase.toLowerCase()});
 }
 const fecha=/\bOn ((?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}),? (?:the company|we|the registrant) (?:issued and sold|closed|completed|consummated) (?:an? |the |our |its )?(?:(?:underwritten|registered|direct|public|follow-on|offering|of|sale|aggregate|total|an) ){0,9}([1-9][\d,]{0,20}) (?:newly issued )?shares of (?:its |our )?((?:class [a-z] )?(?:common stock|ordinary shares))\b/gi;
 for(const m of t.matchAll(fecha)){
   const dia=new Date(m[1]+' UTC');
   if(!Number.isFinite(+dia)||dia.toLocaleDateString('en-US',{timeZone:'UTC',month:'long',day:'numeric',year:'numeric'}).toLowerCase()!==m[1].toLowerCase())continue;
   const x=t.slice(m.index+m[0].length,m.index+m[0].length+280).split(/\.\s|[;!?]/)[0];
   const ant=t.slice(Math.max(0,m.index-200),m.index).split(/\.\s|[;!?]/).pop();
   if(/\b(?:if|assuming|pro forma|hypothetical|unless|would|could|may|expected|proposed|subject to|not|conditional|illustrative|treasury|selling stockholders|upon exercise|pre-funded|warrants?|in lieu|up to|option)\b/i.test(ant+' '+x))continue;
   const n=unidades([null,m[2]]);
   if(!n||!/^(?:\d{1,3}(?:,\d{3})+|\d+)$/.test(m[2]))continue;
   const precioM=/^ at (?:a |an |the )?(?:public offering |purchase |offering |issue )?(?:price of )?\$\s*(\d+(?:\.\d+)?) per share\b/i.exec(x);
   const e={fecha:dia.toISOString().slice(0,10),clase:m[3].toLowerCase(),nuevas:n,precioUSD:Number(precioM?.[1])||null,extracto:m[0]+x};
   if(!out.emisiones.some(v=>v.fecha===e.fecha&&v.clase===e.clase&&v.nuevas===n&&v.precioUSD===e.precioUSD)&&out.emisiones.length<5)out.emisiones.push(e);
 }
 return out;
}

export async function onRequestGet({request,env}){
 const q=new URL(request.url).searchParams;
 const sym=(q.get('symbol')||'').trim().toUpperCase(),raw=q.get('url')||'';
 if(!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(sym)||raw.length>350)return responder({error:'Parámetros no válidos.'},400);
 let u;try{u=new URL(raw);}catch{return responder({error:'Enlace SEC no válido.'},400);}
 const m=u.pathname.match(/^\/Archives\/edgar\/data\/([1-9]\d*)\/([0-9]{18})\/([A-Za-z0-9_.-]+)$/);
 if(u.protocol!=='https:'||u.hostname!=='www.sec.gov'||u.port||u.username||u.password||u.search||u.hash||!m||!/^.+\.(?:htm|html|txt)$/i.test(m[3]))return responder({error:'Solo se permiten documentos SEC HTML/TXT con ruta validada.'},400);
 const ua=String(env.SEC_USER_AGENT||'').trim();if(ua.length<12||!ua.includes('@'))return responder({error:'Falta configurar SEC_USER_AGENT en Cloudflare.'},503);
 try{
   const mapRes=await fetch('https://www.sec.gov/files/company_tickers.json',{headers:{'User-Agent':ua,'Accept':'application/json'},redirect:'manual'});
   if(!mapRes.ok)return responder({error:'No se pudo validar el ticker frente a SEC.'},502);
   const mapa=await mapRes.json();const reg=Object.values(mapa).find(v=>String(v?.ticker||'').toUpperCase()===sym);
   if(!reg||String(Number(m[1]))!==String(reg.cik_str))return responder({error:'El documento no coincide con el emisor consultado.'},400);
   if(q.get('modo')==='seguimiento72')return await buscar72(reg.cik_str,ua,q);
   const res=await fetch(u.href,{headers:{'User-Agent':ua,'Accept':'text/html,text/plain;q=0.9'},redirect:'manual'});
   if(!res.ok)return responder({error:'SEC no permite recuperar este documento ahora (HTTP '+res.status+'). Abrir enlace original.'},502);
   const ct=res.headers.get('content-type')||'';
   if(!/text\/|application\/octet-stream/i.test(ct))return responder({error:'El documento no es HTML ni texto; ábrelo en la SEC.'},415);
   const doc=await textoAcotado(res);if(doc.error)return responder({error:doc.error},doc.status);
   const texto=normalizar(doc.texto);const hallazgos=[];
   for(const [tema,exp] of TEMAS){let match,cnt=0;while((match=exp.exec(texto))&&cnt<3&&hallazgos.length<15){const start=Math.max(0,match.index-140),end=Math.min(texto.length,match.index+match[0].length+230);hallazgos.push({tema,extracto:(start?'…':'')+texto.slice(start,end)+(end<texto.length?'…':'')});cnt++;}}
   const financiacion68=detectarF68(texto);
   const financiacion69=detectar69(texto,financiacion68);
   const info=dilucion71(texto,financiacion69);
   const seguimiento72=datos72(texto,financiacion69,info);
   if(info.eventos.length&&!seguimiento72.emisiones.length&&financiacion69.estado==='cierre')financiacion69.estado='indicio';
   info.eventos=seguimiento72.emisiones;
   return responder({cierres73:cierresRedondeados(texto),seguimiento72,financiacion68,financiacion69,dilucion71:info,symbol:sym,url:u.href,formato:/\.txt$/i.test(m[3])?'TXT':'HTML',consultado:new Date().toISOString(),bytesAnalizados:doc.bytesAnalizados,truncado:false,hallazgos,pistasF53:pistasFinanciacionF53(texto),ofertasF63:ofertasF63(texto),indiciosF64:indiciosOperacionF64(texto),cierresDeclarados:cierresDeclaradosSEC(texto),clasificacionF65:clasificarContextosF65(texto),alcanceOfertasF63:'Búsqueda independiente de frases literales en el texto normalizado del documento leído; máximo 6 cantidades únicas. Un patrón puede omitir ofertas o encontrar cantidades de contexto. Contrastar original SEC.',cifrasF57:cifrasF57(texto),revisionF58:avisosRepeticionF58(cifrasF57(texto)),revisionF59:revisionDocumentoF59(texto),advertencia:'Búsqueda literal de términos en un único documento SEC, sin interpretación financiera ni revisión de anexos. Un resultado positivo no confirma acciones emitidas; uno negativo no descarta dilución. Abrir y contrastar el original.'});
 }catch(e){return responder({error:'Lectura SEC no disponible: '+String(e?.message||'fallo de conexión')},502);}
}
