// Fixed local teaching accounts, no real GPS data.
const fleet=Array.from({length:5},(_,i)=>({name:`VAN-0${i+1} Driver`,email:`driver${i?i+1:''}@logistics.com`,role:'driver',vehicle:`VAN-0${i+1}`}));
const reserved=['customer@logistics.com','customer2@logistics.com','ops@logistics.com','wh@logistics.com','admin@logistics.com',...fleet.map(d=>d.email)];
// Illustrative district reference points; approximate straight-line distances, not road routing.
const centers={'Central and Western':[22.28,114.15],'Wan Chai':[22.278,114.175],Eastern:[22.284,114.22],Southern:[22.247,114.164],'Yau Tsim Mong':[22.315,114.17],'Sham Shui Po':[22.33,114.16],'Kowloon City':[22.33,114.19],'Wong Tai Sin':[22.345,114.2],'Kwun Tong':[22.315,114.225],'Kwai Tsing':[22.36,114.13],'Tsuen Wan':[22.37,114.11],'Tuen Mun':[22.39,113.97],'Yuen Long':[22.445,114.025],North:[22.5,114.13],'Tai Po':[22.45,114.17],'Sha Tin':[22.38,114.19],'Sai Kung':[22.38,114.27],Islands:[22.285,113.95]};
const base='Kowloon City';
function distance(a,b){if(a===b)return 0;const p=centers[a]||centers[base],q=centers[b];if(!q)return Infinity;return Math.hypot((p[0]-q[0])*111,(p[1]-q[1])*103);}
module.exports={fleet,reserved,base,distance};
