const store=require('./local-store');
module.exports=async()=>{store.init();console.log('Local database ready:',store.file);};
