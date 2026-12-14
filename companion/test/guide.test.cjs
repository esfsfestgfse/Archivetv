const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
test('the display renders and tunes the last channel in the complete guide',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../public/screen.js'),'utf8');
 const from=source.indexOf('  function updateGuide('),to=source.indexOf('  function applyCommand(',from);
 function node(){return {children:[],events:{},append(x){this.children.push(x);},setAttribute(k,v){this[k]=v;},addEventListener(k,fn){this.events[k]=fn;}};}
 const list={replaceChildren(fragment){this.children=fragment.children;}},empty={},commands=[];
 const scope={channel:999,document:{createDocumentFragment:node,createElement:node},byId:id=>id==='guide-list'?list:empty,receiverCommand:(action,p)=>commands.push({action,...p}),setGuide:open=>{scope.open=open;}};
 vm.createContext(scope);vm.runInContext(source.slice(from,to),scope);
 const items=Array.from({length:289},(_,i)=>({num:i===288?999:i+1,name:'Channel '+i}));
 scope.updateGuide({open:true,items});assert.equal(list.children.length,289);assert.equal(scope.open,true);
 const last=list.children.at(-1);assert.equal(last.children[0].textContent,999);assert.equal(last['aria-current'],'true');
 last.events.click();assert.deepEqual(commands,[{action:'TUNE',channel:999}]);assert.equal(scope.open,false);
});
