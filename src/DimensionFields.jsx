import {useState} from "react";
import {Check, ChevronDown, CreditCard, Layers, ListTree, Store} from "lucide-react";
import {dimensions} from "./explorer";
import {dimensionOptions,fields} from "./activityQuery.js";
import "./ActivityFilters.css";

const icons={category:Layers,subType:ListTree,payment:CreditCard,merchant:Store};

function Facet({field,rows,f,set,context}) {
  const [term,search]=useState("");
  const values=f[field];
  const options=dimensionOptions(rows,f,field,context).filter(([name])=>name.toLowerCase().includes(term.trim().toLowerCase()));
  return <div className="af-facet">
    <div className="af-line"><input type="search" aria-label={"Find "+dimensions[field]} placeholder={"Find "+dimensions[field].toLowerCase()}
      value={term} onChange={e=>search(e.target.value)}/>
      {values.length>0 && <button onClick={()=>set({...f,[field]:[]})}>Clear</button>}
    </div>
    <div className="af-options">
      {options.map(([name,count])=>{
        const chosen=values.includes(name);
        return <button key={name} aria-pressed={chosen}
          onClick={()=>set({...f,[field]:chosen?values.filter(x=>x!==name):[...values,name]})}>
          <i>{chosen && <Check/>}</i><span>{name}</span><small>{count}</small>
        </button>;
      })}
      {!options.length && <p>{term?"No matching options.":"No matches. Try clearing another filter."}</p>}
    </div>
  </div>;
}

export default function DimensionFields({rows,f,set,context}) {
  const [expanded,toggle]=useState("");
  return (
    <div className="af-criteria">
      {fields.map(key=>{
        const Icon=icons[key], open=expanded===key;
        return <div key={key}>
          <button className="af-field" aria-expanded={open} onClick={()=>toggle(open?"":key)}>
            <Icon/><span>{dimensions[key]}</span>
            <small>{f[key].length>1 ? f[key].length+" selected" : f[key][0] || "All"}</small><ChevronDown/>
          </button>
          {open && <Facet {...{rows,f,set,context}} field={key}/>}
        </div>;
      })}
    </div>
  );
}
