// Test-only asynchronous transport. Delegates to the fixture's former command mock.
const transportRequire = typeof require === 'function' ? require : ()=>{throw Error('fixture module unavailable')}
const transportJobs = new Map()
let transportId = 0
const transportShell = {
    begin(command) {
        const id = ++transportId
        const state = {done:false, value:null, error:null}
        transportJobs.set(id,state)
        Promise.resolve().then(()=>transportRequire('bridge').Shell.execAsync(command))
            .then(value=>{state.value=value;state.done=true},error=>{state.error=error;state.done=true})
        return id
    },
    poll(id) {
        const state=transportJobs.get(id)
        if(!state)throw Error('unknown fixture job')
        if(!state.done)return null
        transportJobs.delete(id)
        if(state.error)throw state.error
        return state.value
    },
    cancel(id) {transportJobs.delete(id)}
}
globalThis.require = name => name==='penscheduler'?{Shell:transportShell}:transportRequire(name)
