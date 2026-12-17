'use strict';
const ROLES=Object.freeze(['superadmin','administrador','broker','consultor','vendedor']);
const CHILDREN=Object.freeze({superadmin:['administrador','broker'],administrador:['broker'],broker:['consultor'],consultor:['vendedor'],vendedor:[]});
function normalizedRole(role){if(role==='admin')return 'administrador';if(role==='asesor')return 'consultor';return role;}
function canCreate(parent,child){return (CHILDREN[normalizedRole(parent)]||[]).includes(normalizedRole(child));}
function isActive(u){return !!u&&u.active!==false&&u.status!=='suspendido';}
function canManage(actor,target){if(!isActive(actor)||!target)return false;const a=normalizedRole(actor.role),t=normalizedRole(target.role);if(a==='superadmin')return t!=='superadmin'||actor.uid===target.uid;if(a==='administrador')return t!=='superadmin'&&target.uid!==actor.uid;if(actor.uid===target.uid)return false;return Array.isArray(target.ancestorUids)&&target.ancestorUids.includes(actor.uid);}
function cleanName(s){return typeof s==='string'?s.trim().replace(/\s+/g,' '):'';}
function cleanPhone(s){return String(s||'').replace(/[^0-9+]/g,'').slice(0,25);}
function validateNewUser(body){const name=cleanName(body?.name),email=String(body?.email||'').trim().toLowerCase(),role=normalizedRole(String(body?.role||'')),phone=cleanPhone(body?.phone);if(name.length<3||name.length>120)throw Error('Nombre inválido');if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw Error('Correo inválido');if(!ROLES.includes(role)||role==='superadmin')throw Error('Rol no permitido');return {name,email,role,phone};}
module.exports={ROLES,CHILDREN,normalizedRole,canCreate,canManage,validateNewUser,isActive};
