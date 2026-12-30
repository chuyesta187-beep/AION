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
  ["Investigador", "Analiza con rigor, separa hechos de hipótesis y señala incertidumbres."],
  ["Estudio", "Actúa como tutor: explica paso a paso, adapta la dificultad, haz preguntas de práctica y no des solo la respuesta final."]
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
  const [language, setLanguage] = useState<"es" | "en">("es");
  const [responseStyle, setResponseStyle] = useState<"breve" | "equilibrado" | "detallado">("equilibrado");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("aion-language");
      const savedStyle = localStorage.getItem("aion-response-style");
      if (savedStyle === "breve" || savedStyle === "equilibrado" || savedStyle === "detallado") setResponseStyle(savedStyle);
      const detected = (navigator.languages?.[0] || navigator.language || "es").toLowerCase().startsWith("en") ? "en" : "es";
      setLanguage(saved === "es" || saved === "en" ? saved : detected);
    } catch { setLanguage("es"); }
  }, []);

  const text = language === "en" ? {
    title: "AION Studio", subtitle: "Tools and workspace", modes: "AI modes", creator: "Web creator", space: "My space", gallery: "Gallery", memory: "Memory", tools: "Tools", deploy: "Deploy",
    choose: "Choose how AION works", active: "Active mode:", use: "Use this mode in chat", create: "Website creator", siteName: "Website name", description: "Description", makeZip: "Create and download ZIP",
    mySpace: "My space", openFiles: "Open my files", creations: "My creations", projects: "Project memory", save: "Save note", search: "Search memory", quick: "Quick tools",
    deployTitle: "Publish with Vercel", deployDesc: "Deploy your website and get a public URL. Open Vercel to import a GitHub repository or manage an existing project.",
    openVercel: "Open Vercel dashboard", docs: "Vercel deployment guide", deployNote: "To publish a site, connect its GitHub repository in Vercel. AION does not publish it automatically yet.", language: "Language", auto: "Detected automatically from your browser."
  } : {
    title: "Centro de AION", subtitle: "Herramientas y espacio de trabajo", modes: "Modos IA", creator: "Creador web", space: "Mi espacio", gallery: "Galería", memory: "Memoria", tools: "Herramientas", deploy: "Deploy",
    choose: "Elige cómo trabaja AION", active: "Modo activo:", use: "Usar este modo en el chat", create: "Creador de sitios web", siteName: "Nombre del sitio", description: "Descripción", makeZip: "Crear y descargar ZIP",
    mySpace: "Mi espacio", openFiles: "Abrir mis archivos", creations: "Mis creaciones", projects: "Memoria de proyectos", save: "Guardar nota", search: "Buscar en la memoria", quick: "Herramientas rápidas",
    deployTitle: "Publicar con Vercel", deployDesc: "Publica tu sitio y consigue una dirección pública. Abre Vercel para importar un repositorio de GitHub o administrar un proyecto existente.",
    openVercel: "Abrir panel de Vercel", docs: "Guía de despliegue de Vercel", deployNote: "Para publicar un sitio, conecta su repositorio de GitHub en Vercel. AION todavía no lo publica automáticamente.",
    language: "Idioma", auto: "Detectado automáticamente según tu navegador."
  };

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
    <button type="button" className="sidebar-item aion-studio-launch aion-personalize-launch" onClick={() => { setOpen(true); setTab("Personalizar"); }}><svg className="aion-menu-icon aion-studio-glyph" viewBox="0 0 32 32" aria-hidden="true"><path d="M5 9h22M5 16h22M5 23h22"/><circle cx="12" cy="9" r="3" fill="#090909"/><circle cx="21" cy="16" r="3" fill="#090909"/><circle cx="14" cy="23" r="3" fill="#090909"/></svg><span>Personalizar</span><em>AJUSTES</em></button>
    {open && <div className="aion-studio-backdrop" onClick={() => setOpen(false)}>
      <div className="aion-studio-panel" role="dialog" aria-modal="true" aria-label="Centro de AION" onClick={e => e.stopPropagation()}>
        <header><div><strong>{text.title}</strong><small>{text.subtitle}</small></div><label className="aion-language-control">{text.language}<select value={language} onChange={e=>{const next=e.target.value as "es"|"en";setLanguage(next);localStorage.setItem("aion-language",next);}}><option value="es">Español</option><option value="en">English</option></select></label><button type="button" onClick={() => setOpen(false)} aria-label="Cerrar">×</button></header>
        <nav>{["Modos IA","Creador web","Mi espacio","Galería","Memoria","Herramientas","Aplicaciones","Personalizar","Deploy"].map(item=><button type="button" className={tab===item?"active":""} onClick={()=>{setTab(item);setStatus("");}} key={item}>{item==="Modos IA"?text.modes:item==="Creador web"?text.creator:item==="Mi espacio"?text.space:item==="Galería"?text.gallery:item==="Memoria"?text.memory:item==="Herramientas"?text.tools:item==="Aplicaciones"?"Aplicaciones":item==="Personalizar"?"Personalizar":text.deploy}</button>)}</nav>
        <div className="aion-studio-content">
          {tab==="Modos IA" && <><h2>{text.choose}</h2><div className="aion-studio-grid">{modes.map(([name,desc])=><button type="button" className={mode===name?"chosen":""} key={name} onClick={()=>setMode(name)}><b>{name}</b><span>{desc}</span></button>)}</div><p className="aion-studio-hint">Modo activo: {mode}</p><button className="aion-studio-primary" type="button" onClick={()=>{const instruction=modes.find(m=>m[0]===mode)?.[1]||"";onPrompt("Usa este modo de trabajo: "+instruction+"\n\n");setOpen(false);}}>Usar este modo en el chat</button></>}
          {tab==="Creador web" && <><h2>{text.create}</h2><label>{text.siteName}<input value={siteName} onChange={e=>setSiteName(e.target.value)}/></label><label>{text.description}<input value={siteIdea} onChange={e=>setSiteIdea(e.target.value)}/></label><p className="aion-studio-hint">Genera una web inicial con HTML, CSS y JavaScript, lista para ampliar.</p><button className="aion-studio-primary" type="button" onClick={createWebsiteZip}>{text.makeZip}</button></>}
          {tab==="Mi espacio" && <><h2>{text.mySpace}</h2><p>Administra tus archivos privados guardados en AION.</p><button className="aion-studio-primary" type="button" onClick={()=>{setOpen(false);onOpenSpace();}}>{text.openFiles}</button></>}
          {tab==="Galería" && <><h2>{text.creations}</h2>{creations.length?creations.map(item=><article className="aion-studio-item" key={item.id}><b>{item.name}</b><span>{item.kind} · {item.date}</span></article>):<p className="aion-studio-hint">Aquí aparecerán los sitios ZIP creados desde este centro.</p>}</>}
          {tab==="Memoria" && <><h2>{text.projects}</h2><label>Nombre<input value={projectName} onChange={e=>setProjectName(e.target.value)} placeholder="Ej. Mi aplicación"/></label><label>Nota<textarea value={projectNote} onChange={e=>setProjectNote(e.target.value)} placeholder="Decisiones, pendientes o detalles importantes"/></label><button className="aion-studio-primary" type="button" onClick={saveProject}>{text.save}</button><input className="aion-studio-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder={text.search}/>{filtered.map(p=><article className="aion-studio-item" key={p.id}><b>{p.name}</b><span>{p.note||"Sin notas"} · {p.updated}</span><button type="button" onClick={()=>saveProjects(projects.filter(x=>x.id!==p.id))}>Eliminar</button></article>)}</>}
          {tab==="Herramientas" && <><h2>{text.quick}</h2><div className="aion-studio-grid">{[["Planificar","Ayúdame a organizar este proyecto en pasos concretos."],["Depurar código","Revisa este código, encuentra errores y propón una corrección."],["Escribir","Ayúdame a redactar un texto claro y bien estructurado."],["Ideas","Propón ideas originales para un proyecto web nuevo."]].map(([name,prompt])=><button type="button" key={name} onClick={()=>{onPrompt(prompt);setOpen(false);}}><b>{name}</b><span>Enviar una solicitud preparada al chat.</span></button>)}</div><button className="aion-studio-primary" type="button" onClick={async()=>{if (!("Notification" in window)) { setStatus("Este navegador no admite notificaciones."); return; } const permission=await Notification.requestPermission(); setStatus(permission==="granted"?"Notificaciones activadas. AION te avisará cuando termine una tarea y la pestaña esté en segundo plano.":"No se activaron las notificaciones.");}}>Activar notificaciones</button></>}
          {tab==="Aplicaciones" && <><h2>Centro de aplicaciones</h2><p className="aion-studio-hint">Accesos rápidos a funciones integradas de AION.</p><div className="aion-studio-grid">{[
            ["Redactar","Ayúdame a redactar y mejorar un texto."],
            ["Aprender","Actúa como tutor y enséñame este tema paso a paso."],
            ["Programar","Ayúdame a crear, revisar y corregir código."],
            ["Investigar","Investiga este tema, separa hechos de hipótesis y cita fuentes cuando sea posible."],
            ["Crear imagen","Quiero crear una imagen. Ayúdame a preparar una descripción detallada."],
            ["Planificar","Organiza mi idea en tareas y pasos concretos."]
          ].map(([name,prompt])=><button type="button" key={name} onClick={()=>{onPrompt(prompt);setOpen(false);}}><b>{name}</b><span>Abrir esta herramienta en el chat.</span></button>)}</div></>}
          {tab==="Personalizar" && <><h2>Personalizar AION</h2><p className="aion-studio-hint">Elige cómo quieres recibir las respuestas. La preferencia se guarda en este dispositivo.</p><label>Estilo de respuesta<select value={responseStyle} onChange={event=>{const next=event.target.value as "breve"|"equilibrado"|"detallado";setResponseStyle(next);localStorage.setItem("aion-response-style",next);}}><option value="breve">Breve y directo</option><option value="equilibrado">Equilibrado</option><option value="detallado">Detallado y explicado</option></select></label><button className="aion-studio-primary" type="button" onClick={()=>{const instruction=responseStyle==="breve"?"Responde de forma breve y directa, sin perder información esencial.":responseStyle==="detallado"?"Explica con detalle, ejemplos y pasos claros cuando sea útil.":"Usa respuestas equilibradas: claras, completas y sin extenderte innecesariamente.";onPrompt(instruction+" Aplica esta preferencia en adelante.");setOpen(false);}}>Aplicar preferencia en el chat</button></>}
          {tab==="Deploy" && <><h2>{text.deployTitle}</h2><p className="aion-studio-hint">{text.deployDesc}</p><a className="aion-studio-primary aion-deploy-link" href="https://vercel.com/dashboard" target="_blank" rel="noopener noreferrer">{text.openVercel} ↗</a><a className="aion-deploy-docs" href="https://vercel.com/docs/deployments/overview" target="_blank" rel="noopener noreferrer">{text.docs} ↗</a><p className="aion-studio-hint">{text.deployNote}</p></>}
          {status && <p className="aion-studio-status">{status}</p>}
        </div>
      </div>
    </div>}
  </section>;
}
