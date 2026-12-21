// Wind and water are bands of the same noise, read at independent offsets.
// Frequencies are in Hz. Tide is a period in seconds, bell is the fundamental.
const places = {
    chidorigafuchi: { wind:270, water:520, flow:.14, bird:1820, oar:true },
    daigoji:        { wind:245, water:610, flow:.11, bell:138 },
    fushimi:    { wind:225, water:490, flow:.14, bird:1790, oar:true },
    funakawa:   { wind:195, water:810, flow:.19, bird:2070 },
    sumaura:    { wind:180, water:125, flow:.36, tide:7.8 },
    kawaguchi:  { wind:245, water:195, flow:.22, tide:5.6 },
    miyajima:   { wind:165, water:150, flow:.32, tide:8.9 },
    yoshino:    { wind:240, water:870, flow:.09, bell:127 },
    kiyomizu:   { wind:290, water:980, flow:.18, bell:146 },
    rurikoin:   { wind:335, water:740, flow:.09, bamboo:true },
    arashiyama: { wind:210, water:455, flow:.23, bamboo:true },
    toji:       { wind:265, water:560, flow:.11, bell:104 }
};
const between=(low,high)=>low+Math.random()*(high-low);

function field(ctx,noise,master,name) {
    const {wind,water,flow,bird,oar,tide,bell,bamboo}=places[name];
    const mix=ctx.createGain();
    mix.gain.value=0;
    mix.connect(master);
    const sources=new Set(), timers=[];
    function play(source,at,duration) {
        sources.add(source);
        source.onended=()=>{
            sources.delete(source);
            source.disconnect();
        };
        if (source.buffer) source.start(at,between(0,noise.duration));
        else source.start(at);
        if (duration) source.stop(at+duration);
    }
    function output(node,pan) {
        const space=ctx.createStereoPanner();
        space.pan.value=pan;
        node.connect(space).connect(mix);
    }
    function oscillator(hz) {
        const wave=ctx.createOscillator();
        wave.frequency.value=hz;
        return wave;
    }
    function modulate(wave,param,depth) {
        const width=ctx.createGain();
        width.gain.value=depth;
        wave.connect(width).connect(param);
    }
    function wash(hz,level,pan,wave,depth) {
        const source=ctx.createBufferSource(), band=ctx.createBiquadFilter(), gain=ctx.createGain();
        source.buffer=noise;
        source.loop=true;
        band.type='bandpass';
        band.frequency.value=hz;
        gain.gain.value=level;
        source.connect(band).connect(gain);
        output(gain,pan);
        modulate(wave,gain.gain,level*depth);
        modulate(wave,band.frequency,hz*.19);
        play(source,ctx.currentTime);
    }

    // The slower swell opens the high band with the wash of foam.
    const breeze=oscillator(between(.075,.135));
    const current=oscillator(tide ? 1/tide : between(.24,.42));
    const gusts=oscillator(.043);
    modulate(gusts,breeze.frequency,.033);
    modulate(breeze,current.frequency,current.frequency.value*.19);
    wash(wind,.26,-.45,breeze,.37);
    wash(tide ? 920 : 1960,tide ? .032 : .042,.42,gusts,.48);
    wash(water,flow,.28,current,tide ? .63 : .21);
    wash(tide ? 730 : water*2.7,flow*(tide ? .18 : .24),-.23,current,tide ? .83 : .36);
    for (const wave of [breeze,current,gusts]) play(wave,ctx.currentTime);

    function tone(at,hz,end,volume,attack,duration,pan) {
        const wave=oscillator(hz), envelope=ctx.createGain();
        wave.frequency.setValueAtTime(hz,at);
        wave.frequency.exponentialRampToValueAtTime(end,at+duration);
        envelope.gain.setValueAtTime(0,at);
        envelope.gain.linearRampToValueAtTime(volume,at+attack);
        envelope.gain.exponentialRampToValueAtTime(.00001,at+duration);
        wave.connect(envelope);
        output(envelope,pan);
        play(wave,at,duration);
    }
    // Keep only the next call on a timer. The audio clock shapes each note.
    function repeat(first,min,max,sound) {
        const index=timers.length;
        function schedule(delay) {
            timers[index]=setTimeout(()=>{
                sound(ctx.currentTime+.025);
                schedule(between(min,max));
            },delay*1000);
        }
        schedule(first);
    }
    if (bird) repeat(between(5,10),13,24,at=>{
        const hz=bird*between(.91,1.12), pan=between(-.7,.7);
        tone(at,hz,hz*1.44,.007,.06,.27,pan);
        tone(at+.19,hz*1.24,hz*.76,.005,.04,.34,pan);
    });
    if (oar) repeat(1.7,3.3,3.8,at=>{
        tone(at,315,195,.008,.012,.26,-.38);
        const splash=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=ctx.createGain();
        splash.buffer=noise;
        splash.loop=true;
        filter.type='bandpass';
        filter.frequency.setValueAtTime(370,at);
        filter.frequency.exponentialRampToValueAtTime(1700,at+.95);
        gain.gain.setValueAtTime(0,at);
        gain.gain.linearRampToValueAtTime(.19,at+.18);
        gain.gain.exponentialRampToValueAtTime(.0001,at+1.45);
        splash.connect(filter).connect(gain);
        output(gain,-.4);
        play(splash,at,1.45);
    });
    if (bell || bamboo) repeat(between(20,24),20,35,at=>{
        if (bamboo) {
            tone(at,660,530,.012,.006,.39,.4);
            tone(at+.09,915,810,.004,.005,.28,.4);
        } else {
            // Closely spaced modes beat gently under the shorter upper partial.
            tone(at,bell,bell,.019,.09,10,-.24);
            tone(at,bell+.54,bell+.54,.009,.1,8,.24);
            tone(at,bell*2.68,bell*2.68,.006,.04,5,-.1);
        }
    });
    return {
        name, gain:mix.gain,
        dispose() {
            timers.forEach(clearTimeout);
            for (const source of sources) {
                source.stop();
                source.disconnect();
            }
            sources.clear();
            mix.disconnect();
        }
    };
}

// Hold the actual level on a second keypress, including mid-fade.
function hold(param,now) {
    const level=param.value;
    // Explicitly anchor the next ramp even if the last one ended long ago.
    param.cancelScheduledValues(now);
    param.setValueAtTime(level,now);
    return level;
}

// Bake the patter into a stereo loop. Short noise grains land independently
// on either side and wrap across the seam, without scheduling a node per drop.
function rainfall(ctx,noise,master) {
    const rate=ctx.sampleRate, white=noise.getChannelData(0);
    const texture=ctx.createBuffer(2,Math.round(rate*5.37),rate);
    for (let side=0;side<2;side++) {
        const data=texture.getChannelData(side);
        const offset=Math.floor(between(0,white.length));
        for (let i=0;i<data.length;i++) data[i]=.036*white[(i+offset)%white.length];
        for (let at=0;at<data.length;at+=Math.ceil(rate*between(.002,.046))) {
            const length=Math.ceil(rate*between(.009,.035)), level=between(.025,.13);
            const start=Math.floor(between(0,white.length-length));
            for (let i=0;i<length;i++) {
                const decay=1-i/length;
                data[(at+i)%data.length]+=white[start+i]*level*decay*decay;
            }
        }
    }
    const source=ctx.createBufferSource(), band=ctx.createBiquadFilter(), mix=ctx.createGain();
    source.buffer=texture;
    source.loop=true;
    band.type='bandpass';
    band.frequency.value=2800;
    band.Q.value=.68;
    mix.gain.value=0;
    source.connect(band).connect(mix).connect(master);
    source.start();
    return {
        gain:mix.gain,
        dispose() {
            clearTimeout(this.retire);
            source.stop();
            source.disconnect();
            band.disconnect();
            mix.disconnect();
        }
    };
}

export function createSoundscape(onChange) {
    let ctx, master, noise, current, closing, enabled=false;
    let raining=false, rain;
    const fields=new Set();
    function dispose() {
        clearTimeout(closing);
        rain?.dispose();
        rain=null;
        for (const layer of fields) {
            clearTimeout(layer.retire);
            layer.dispose();
        }
        fields.clear();
        master?.disconnect();
        ctx?.close().catch(()=>{});
        ctx=master=noise=current=null;
        if (enabled) {
            enabled=false;
            onChange(false);
        }
    }
    // Rain spans scene crossfades. Re-entering rain during a fade reverses
    // its envelope in place, keeping a single loop even on rapid keypresses.
    function syncRain() {
        if (!enabled) return;
        if (raining) {
            if (rain && !rain.retire) return;
            rain ??= rainfall(ctx,noise,master);
            clearTimeout(rain.retire);
            rain.retire=null;
        } else {
            if (!rain || rain.retire) return;
            rain.retire=setTimeout(()=>{
                rain.dispose();
                rain=null;
            },850);
        }
        const now=ctx.currentTime;
        hold(rain.gain,now);
        rain.gain.linearRampToValueAtTime(raining ? 1 : 0,now+.8);
    }
    function setWeather(mode) {
        raining=mode===2;
        syncRain();
    }
    function change(name) {
        if (!enabled || name===current?.name) return;
        const previous=current;
        current=field(ctx,noise,master,name);
        fields.add(current);
        if (!previous) {
            current.gain.value=1;
            return;
        }
        // Piecewise equal-power crossfade. Each retiring scene owns its cleanup.
        const now=ctx.currentTime, start=hold(previous.gain,now);
        current.gain.setValueAtTime(0,now);
        for (let i=1;i<=8;i++) {
            const t=i/8, at=now+1.4*t;
            previous.gain.linearRampToValueAtTime(start*Math.cos(t*Math.PI/2),at);
            current.gain.linearRampToValueAtTime(Math.sin(t*Math.PI/2),at);
        }
        previous.retire=setTimeout(()=>{
            fields.delete(previous);
            previous.dispose();
        },1450);
    }
    function stop() {
        if (!enabled) return;
        enabled=false;
        onChange(false);
        if (ctx.state!=='running') return dispose();
        const now=ctx.currentTime, gain=master.gain;
        const level=hold(gain,now);
        gain.exponentialRampToValueAtTime(Math.max(.00001,level*.04),now+.43);
        gain.linearRampToValueAtTime(.00001,now+.5);
        closing=setTimeout(dispose,550);
    }
    function toggle(name) {
        if (enabled) return stop();
        clearTimeout(closing);
        try {
            if (!ctx) {
                ctx=new AudioContext();
                master=ctx.createGain();
                master.gain.value=.00001;
                master.connect(ctx.destination);
                noise=ctx.createBuffer(1,ctx.sampleRate*6,ctx.sampleRate);
                const data=noise.getChannelData(0);
                for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
            }
            const running=ctx;
            ctx.resume().catch(()=>{if (ctx===running) dispose();});
            enabled=true;
            change(name);
            syncRain();
            const now=ctx.currentTime, gain=master.gain;
            const level=hold(gain,now);
            gain.linearRampToValueAtTime(Math.max(.009,level),now+.08);
            gain.exponentialRampToValueAtTime(.68,now+1.2);
            onChange(true);
        } catch {
            dispose();
        }
    }
    return {get enabled(){return enabled;}, toggle, change, setWeather, stop};
}
