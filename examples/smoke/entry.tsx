import React from "react";
import {Composition, registerRoot, staticFile} from "remotion";
import {TalkingHead} from "./TalkingHead";
const segments = [{fromMs:100,toMs:600},{fromMs:1100,toMs:1800}];
const captions = [
  {text:"Первая фраза",startMs:150,endMs:500,timestampMs:null,confidence:null,pageBreakAfter:true},
  {text:" Вторая фраза",startMs:1150,endMs:1720,timestampMs:null,confidence:null,pageBreakAfter:true},
];
const Audit = () => <TalkingHead src={staticFile("reels-smoke.mp4")} segments={segments} captions={captions}/>;
registerRoot(() => <Composition id="ReelsSmoke" component={Audit} width={1080} height={1920} fps={30} durationInFrames={36}/>);
