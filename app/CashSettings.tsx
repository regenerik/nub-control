import {Data,Mutate} from "./lib";
const names=["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const initial=["ENERO 26","FEBRERO 26","MARZO26","ABRIL26","MAYO26","JUNIO26","JULIO26","AGOSTO26","SEPTIEMBRE26","OCTUBRE26","NOVIEMBRE26","DICIEMBRE26"];
export function CashSettings({d,month,mutate}:{d:Data;month:string;mutate:Mutate}){
 const year=month.slice(0,4),source=d.cashSources?.find(x=>x.id===year);
 return <form key={year} onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const raw=String(f.get("spreadsheet"));const spreadsheet=raw.match(/\/spreadsheets\/d\/([^/]+)/)?.[1]||raw.trim();await mutate("cashSource",{year,spreadsheet,tabs:names.map((_,i)=>f.get("tab"+i))});}}>
 <h2>Caja {year}</h2><p>Seleccioná el año con el período superior. Copiá el enlace del archivo de caja y los nombres exactos de sus pestañas.</p>
 <label>Enlace o ID de la planilla<input name="spreadsheet" required defaultValue={source?.spreadsheet||(year==="2026"?"13BcPV_70GLdzuUmkaYJv0mjC73Bc4-GwtXUXfZVoVTo":"")}/></label>
 <div className="grid2">{names.map((name,i)=><label key={name}>{name}<input name={"tab"+i} required defaultValue={source?.tabs[i]||(year==="2026"?initial[i]:"")}/></label>)}</div><button>Guardar caja del año</button></form>;
}
