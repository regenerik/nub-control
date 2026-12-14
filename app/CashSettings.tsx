import {Data,Mutate} from "./lib";
export function CashSettings({d,month,mutate}:{d:Data;month:string;mutate:Mutate}){
 const year=month.slice(0,4),source=d.cashSources?.find(x=>x.id===year);
 return <form key={year} onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const raw=String(f.get("spreadsheet"));const spreadsheet=raw.match(/\/spreadsheets\/d\/([^/]+)/)?.[1]||raw.trim();await mutate("cashSource",{year,spreadsheet,});}}>
 <h2>Caja {year}</h2><p>Seleccioná el año con el período superior. Pegá el enlace del archivo de caja de ese año. Las pestañas se reconocen por el mes y el año, por ejemplo ENERO27.</p>
 <label>Enlace o ID de la planilla<input name="spreadsheet" required defaultValue={source?.spreadsheet||(year==="2026"?"13BcPV_70GLdzuUmkaYJv0mjC73Bc4-GwtXUXfZVoVTo":"")}/></label>
 <button>Guardar caja del año</button></form>;
}
