import test from 'node:test';import assert from 'node:assert/strict';
import {fugulinScore,fugulinCategory,FUGULIN_CATEGORIES,statistics} from '../engine.js';
test('Fugulin: todas as fronteiras e valores ausentes/inválidos',()=>{
  [[9,0],[14,0],[15,1],[20,1],[21,2],[26,2],[27,3],[31,3],[32,4],[36,4]].forEach(([n,c])=>assert.equal(fugulinCategory({fugulin:n}),FUGULIN_CATEGORIES[c]));
  [null,undefined,'',0,8,37,21.5,'abc'].forEach(n=>{assert.equal(fugulinScore({fugulin:n}),null);assert.equal(fugulinCategory({fugulin:n}),'Não informado');});
});
test('estatísticas ignoram Fugulin de leitos não ocupados',()=>{
 const rows=statistics({'201A':1,'201B':1},[{id:'201A',status:'occupied',fugulin:24},{id:'201B',status:'vacant',fugulin:36}],[{slot:1,active:true}],'day');
 assert.equal(rows[0].fugulinTotal,24);assert.equal(rows[0].fugulinKnown,1);
});
