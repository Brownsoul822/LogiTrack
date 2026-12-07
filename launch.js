// Start the actual backend and open the browser only after it reports readiness.
const {spawn}=require('node:child_process');
const path=require('node:path');
const port=process.env.PORT||3000;
const child=spawn(process.execPath,[path.join(__dirname,'server.js')],{stdio:['inherit','pipe','inherit'],cwd:__dirname});
let opened=false, text='';
child.stdout.on('data',data=>{process.stdout.write(data);text+=data.toString();if(!opened&&text.includes('LogiTrack ready:')){opened=true;const url=`http://localhost:${port}/${process.env.LOGITRACK_ENTRY==='staff'?'staff.html':'login.html'}`;const urls=process.env.LOGITRACK_ENTRY==='both'?[`http://localhost:${port}/login.html`,`http://localhost:${port}/staff.html`]:[url];for(const address of urls){if(process.platform==='win32')spawn('cmd.exe',['/d','/c','start','',address],{stdio:'ignore'}).on('error',()=>{});else console.log('Open '+address+' in your browser.');}}});
child.on('exit',code=>process.exitCode=code||0);
process.on('SIGINT',()=>child.kill('SIGINT'));
