"use client";

import React, { useEffect, useState } from "react";
import JSZip from "jszip";

type Props = { onPrompt: (value: string) => void; onOpenSpace: () => void };
type ProjectNote = { id: string; name: string; note: string; updated: string };
type Creation = { id: string; name: string; kind: string; date: string };

const modes = [
  ["General", "Responde con claridad y precisión."],
  ["Programador", "Actúa como programador experto. Entrega soluciones funcionales y explica lo necesario."],
  ["Creativo", "Usa un enfoque creativo y propone ideas originales."],
  ["Investigador", "Analiza con rigor, separa hechos de hipótesis y señala incertidumbres."]
];

export default function AionStudio({ onPrompt, onOpenSpace }: Props) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("Modos IA");
  const [mode, setMode] = useState("General");
  const [siteName, setSiteName] = useState("Mi sitio");
  const [siteIdea, setSiteIdea] = useState("Una página moderna para presentar un proyecto");
  const [projects, setProjects] = useState<ProjectNote[]>([]);
  const [creations, setCreations] = useState<Creation[]>([]);
  const [projectName, setProjectName] = useState("");
  const [projectNote, setProjectNote] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    try {
      setProjects(JSON.parse(localStorage.getItem("aion-project-memory") || "[]"));
      setCreations(JSON.parse(localStorage.getItem("aion-creations") || "[]"));
    } catch { /* Datos locales opcionales. */ }
  }, []);

  function saveProjects(next: ProjectNote[]) {
    setProjects(next);
    localStorage.setItem("aion-project-memory", JSON.stringify(next));
  }
  function saveCreations(next: Creation[]) {
    setCreations(next);
    localStorage.setItem("aion-creations", JSON.stringify(next));
  }
  async function createWebsiteZip() {
    const safeName = siteName.trim() || "Mi sitio";
    const title = safeName.replace(/[<>]/g, "");
    const html = `<!doctype html>
<html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="stylesheet" href="styles.css"></head>
<body><main><span class="eyebrow">BIENVENIDO</span><h1>${title}</h1><p>${siteIdea.replace(/[<>]/g, "")}</p><button id="action">Conocer más</button><small id="message"></small></main><script src="script.js"></script></body></html>`;
    const css = `*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#090b13;color:#f7f7fb;font-family:Inter,system-ui,sans-serif}main{width:min(720px,100%);padding:clamp(28px,7vw,70px);border:1px solid #292d40;border-radius:26px;background:linear-gradient(145deg,#171b2c,#10121c)}.eyebrow{color:#9da9ff;letter-spacing:3px;font-size:12px}h1{font-size:clamp(38px,8vw,70px);margin:20px 0}p{color:#c4c8d8;line-height:1.7;font-size:18px}button{border:0;border-radius:12px;padding:14px 22px;background:#7c83ff;color:white;font-weight:700}small{display:block;margin-top:18px;color:#aeb5ce}`;
    const js = `document.querySelector("#action").addEventListener("click",()=>{document.querySelector("#message").textContent="¡Gracias por visitar este sitio!"});`;
    const zip = new JSZip();
    zip.file("index.html", html); zip.file("styles.css", css); zip.file("script.js", js);
    zip.file("README.txt", "Abre index.html en tu navegador. Edita styles.css para cambiar el diseño y script.js para la interacción.");
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = "aion-sitio-web.zip"; a.click();
    URL.revokeObjectURL(url);
    saveCreations([{ id: crypto.randomUUID(), name: safeName, kind: "Sitio web ZIP", date: new Date().toLocaleString("es-CO") }, ...creations]);
    setStatus("ZIP creado y descargado.");
  }

  function saveProject() {
    if (!projectName.trim()) return;
    saveProjects([{ id: crypto.randomUUID(), name: projectName.trim(), note: projectNote.trim(), updated: new Date().toLocaleString("es-CO") }, ...projects]);
    setProjectName(""); setProjectNote(""); setStatus("Nota guardada en la memoria de proyectos.");
  }

  const filtered = projects.filter(p => (p.name + " " + p.note).toLowerCase().includes(search.toLowerCase()));
  return <section className="aion-studio">
    <button type="button" className="sidebar-item aion-studio-launch" onClick={() => { setOpen(true); setTab("Modos IA"); }}><svg className="aion-menu-icon aion-studio-glyph" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2.8 28.2 9.4v13.2L16 29.2 3.8 22.6V9.4L16 2.8Z"/><path d="m10 21.5 6-12 6 12M12.5 17h7"/><circle cx="25.7" cy="6.3" r="2.1"/></svg><span>Centro de AION</span><em>TOOLS</em></button>
    {open && <div className="aion-studio-backdrop" onClick={() => setOpen(false)}>
      <div className="aion-studio-panel" role="dialog" aria-modal="true" aria-label="Centro de AION" onClick={e => e.stopPropagation()}>
        <header><div><strong>Centro de AION</strong><small>Herramientas y espacio de trabajo</small></div><button type="button" onClick={() => setOpen(false)} aria-label="Cerrar">×</button></header>
        <nav>{["Modos IA","Creador web","Mi espacio","Galería","Memoria","Herramientas"].map(item=><button type="button" className={tab===item?"active":""} onClick={()=>{setTab(item);setStatus("");}} key={item}>{item}</button>)}</nav>
        <div className="aion-studio-content">
          {tab==="Modos IA" && <><h2>Elige cómo trabaja AION</h2><div className="aion-studio-grid">{modes.map(([name,desc])=><button type="button" className={mode===name?"chosen":""} key={name} onClick={()=>setMode(name)}><b>{name}</b><span>{desc}</span></button>)}</div><p className="aion-studio-hint">Modo activo: {mode}</p><button className="aion-studio-primary" type="button" onClick={()=>{const instruction=modes.find(m=>m[0]===mode)?.[1]||"";onPrompt("Usa este modo de trabajo: "+instruction+"\n\n");setOpen(false);}}>Usar este modo en el chat</button></>}
          {tab==="Creador web" && <><h2>Creador de sitios web</h2><label>Nombre del sitio<input value={siteName} onChange={e=>setSiteName(e.target.value)}/></label><label>Descripción<input value={siteIdea} onChange={e=>setSiteIdea(e.target.value)}/></label><p className="aion-studio-hint">Genera una web inicial con HTML, CSS y JavaScript, lista para ampliar.</p><button className="aion-studio-primary" type="button" onClick={createWebsiteZip}>Crear y descargar ZIP</button></>}
          {tab==="Mi espacio" && <><h2>Mi espacio</h2><p>Administra tus archivos privados guardados en AION.</p><button className="aion-studio-primary" type="button" onClick={()=>{setOpen(false);onOpenSpace();}}>Abrir mis archivos</button></>}
          {tab==="Galería" && <><h2>Mis creaciones</h2>{creations.length?creations.map(item=><article className="aion-studio-item" key={item.id}><b>{item.name}</b><span>{item.kind} · {item.date}</span></article>):<p className="aion-studio-hint">Aquí aparecerán los sitios ZIP creados desde este centro.</p>}</>}
          {tab==="Memoria" && <><h2>Memoria de proyectos</h2><label>Nombre<input value={projectName} onChange={e=>setProjectName(e.target.value)} placeholder="Ej. Mi aplicación"/></label><label>Nota<textarea value={projectNote} onChange={e=>setProjectNote(e.target.value)} placeholder="Decisiones, pendientes o detalles importantes"/></label><button className="aion-studio-primary" type="button" onClick={saveProject}>Guardar nota</button><input className="aion-studio-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar en la memoria"/>{filtered.map(p=><article className="aion-studio-item" key={p.id}><b>{p.name}</b><span>{p.note||"Sin notas"} · {p.updated}</span><button type="button" onClick={()=>saveProjects(projects.filter(x=>x.id!==p.id))}>Eliminar</button></article>)}</>}
          {tab==="Herramientas" && <><h2>Herramientas rápidas</h2><div className="aion-studio-grid">{[["Planificar","Ayúdame a organizar este proyecto en pasos concretos."],["Depurar código","Revisa este código, encuentra errores y propón una corrección."],["Escribir","Ayúdame a redactar un texto claro y bien estructurado."],["Ideas","Propón ideas originales para un proyecto web nuevo."]].map(([name,prompt])=><button type="button" key={name} onClick={()=>{onPrompt(prompt);setOpen(false);}}><b>{name}</b><span>Enviar una solicitud preparada al chat.</span></button>)}</div></>}
          {status && <p className="aion-studio-status">{status}</p>}
        </div>
      </div>
    </div>}
  </section>;
}
