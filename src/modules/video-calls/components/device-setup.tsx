"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Camera, CameraOff, Loader2, Mic, MicOff, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { LeadField, selectClassName } from "@/modules/leads/components/lead-ui";
import { BACKGROUND_PROBLEM, createBackground, rememberBackground, savedBackground, type BackgroundId } from "./background";
import { BackgroundPicker } from "./background-picker";
import { canChooseSpeaker, mediaProblem, rememberDevices, savedDevices, type MediaChoice } from "./media";

const stop = (stream: MediaStream | null) => stream?.getTracks().forEach(track => track.stop());

/** The microphone level, drawn straight to the element so the page does not re-render many times a second. */
function MicLevel({stream}: {stream: MediaStream}) {
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!stream.getAudioTracks().length) return;
    let frame = 0, context: AudioContext | null = null;
    try {
      context = new AudioContext();
      const analyser = context.createAnalyser(), samples = new Uint8Array(256);
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      const draw = () => {
        analyser.getByteTimeDomainData(samples);
        const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value - 128)), 0) / 128;
        if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, peak * 2.5).toFixed(2)})`;
        frame = requestAnimationFrame(draw);
      };
      draw();
    } catch { /* the meter is only a hint */ }
    return () => { cancelAnimationFrame(frame); void context?.close().catch(() => undefined); };
  }, [stream]);
  return <div className="flex items-center gap-2 text-xs text-muted-foreground"><Mic className="size-3.5" aria-hidden="true" /><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true"><span ref={bar} className="block h-full origin-left scale-x-0 rounded-full bg-primary" /></span><span>Speak to test</span></div>;
}

function Preview({stream}: {stream: MediaStream}) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => { if (video.current) video.current.srcObject = stream; }, [stream]);
  return <video ref={video} autoPlay playsInline muted aria-label="Your camera preview" className="absolute inset-0 size-full -scale-x-100 object-cover" />;
}

/** The camera picture with the chosen background, for the preview only. The call makes its own. */
function useBackgroundPreview(stream: MediaStream | null, background: BackgroundId) {
  const [made, setMade] = useState<{from: MediaStream; background: BackgroundId; stream: MediaStream | null} | null>(null);
  useEffect(() => {
    const source = stream?.getVideoTracks()[0];
    if (!stream || !source || background === "none") return;
    let active = true, undo: (() => void) | undefined;
    void (async () => {
      try {
        const [{LocalVideoTrack}, effect] = await Promise.all([import("livekit-client"), createBackground(background)]);
        if (!active) return;
        const track = new LocalVideoTrack(source, undefined, true);
        undo = () => void track.stopProcessor().catch(() => undefined);
        await track.setProcessor(effect);
        if (!active) { undo(); return; }
        setMade({from: stream, background, stream: effect.processedTrack ? new MediaStream([effect.processedTrack]) : null});
      } catch { if (active) setMade({from: stream, background, stream: null}); }
    })();
    return () => { active = false; undo?.(); };
  }, [stream, background]);
  const wanted = Boolean(stream?.getVideoTracks().length) && background !== "none";
  const current = made && made.from === stream && made.background === background ? made : null;
  return {stream: wanted ? current?.stream ?? stream : stream, busy: wanted && !current, failed: wanted && current?.stream === null};
}

/**
 * Camera and microphone before joining. The browser's permission prompt appears
 * only when the person asks for the preview or joins, never just for opening the page.
 */
export function DeviceSetup({onJoin, busy = false, joinLabel, children, disabled = false}: {onJoin: (media: MediaChoice) => void; busy?: boolean; joinLabel: string; children?: ReactNode; disabled?: boolean}) {
  const [choice, setChoice] = useState<MediaChoice>({audio: true, video: true});
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [background, setBackground] = useState<BackgroundId>("none");
  const preview = useBackgroundPreview(stream, background);
  const current = useRef<MediaStream | null>(null);
  const attempt = useRef(0);

  const open = useCallback(async (next: MediaChoice) => {
    const mine = ++attempt.current;
    stop(current.current); current.current = null;
    setChoice(next); setProblem(null); setBackground(savedBackground());
    if (!next.audio && !next.video) { setStream(null); return; }
    if (!navigator.mediaDevices?.getUserMedia) { setStream(null); setProblem("This browser cannot use a camera or microphone here."); return; }
    setStarting(true);
    const want = (id: string | undefined) => id ? {deviceId: {ideal: id}} : true;
    // Asked for separately, so a missing camera still leaves a working microphone.
    const tracks: MediaStreamTrack[] = []; const problems: string[] = [];
    if (next.audio) await navigator.mediaDevices.getUserMedia({audio: want(next.microphoneId)}).then(found => { tracks.push(...found.getTracks()); }, error => { problems.push(mediaProblem(error, "microphone")); });
    if (next.video) await navigator.mediaDevices.getUserMedia({video: want(next.cameraId)}).then(found => { tracks.push(...found.getTracks()); }, error => { problems.push(mediaProblem(error, "camera")); });
    if (mine !== attempt.current) { tracks.forEach(track => track.stop()); return; }
    current.current = tracks.length ? new MediaStream(tracks) : null;
    setStream(current.current); setProblem(problems[0] ?? null); setStarting(false);
    setDevices(await navigator.mediaDevices.enumerateDevices().catch(() => []));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const counter = attempt;
    void (async () => {
      const allowed = await Promise.all(["camera", "microphone"].map(name => navigator.permissions?.query({name: name as PermissionName}).then(result => result.state === "granted", () => false) ?? false));
      if (!cancelled && allowed.every(Boolean)) await open({audio: true, video: true, ...savedDevices()});
    })();
    return () => { cancelled = true; counter.current++; stop(current.current); current.current = null; };
  }, [open]);

  function join() {
    attempt.current++; stop(current.current); current.current = null; setStream(null);
    onJoin({...savedDevices(), ...choice});
  }
  const choose = (change: Pick<MediaChoice, "microphoneId" | "cameraId" | "speakerId">) => { rememberDevices(change); void open({...choice, ...change}); };
  const list = (kind: MediaDeviceKind) => devices.filter(device => device.kind === kind && device.deviceId);
  const picker = (kind: MediaDeviceKind, label: string, value: string | undefined, key: "microphoneId" | "cameraId" | "speakerId") => list(kind).length > 1 && <LeadField id={`video-${kind}`} label={label}>
    <select id={`video-${kind}`} className={selectClassName} value={value ?? list(kind)[0].deviceId} onChange={event => choose({[key]: event.target.value})}>
      {list(kind).map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `${label} ${index + 1}`}</option>)}
    </select></LeadField>;
  const hasVideo = Boolean(stream?.getVideoTracks().length);
  const round = "grid size-11 place-items-center rounded-full text-white outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white";

  return <div className="space-y-4">
    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-zinc-900">
      {stream && hasVideo ? <Preview stream={preview.stream ?? stream} /> : <div className="absolute inset-0 grid place-items-center p-6 pb-20 text-center text-sm text-zinc-300">
        {starting ? <Loader2 className="size-5 animate-spin" aria-label="Starting the camera" />
          : !choice.video ? "Your camera is off"
          : <Button variant="secondary" onClick={() => void open({...choice, ...savedDevices()})}><Video aria-hidden="true" />Check camera and microphone</Button>}
      </div>}
      <div className="absolute inset-x-0 bottom-3 flex justify-center gap-3">
        <button type="button" aria-pressed={choice.audio} aria-label={choice.audio ? "Join with microphone off" : "Join with microphone on"} className={cn(round, choice.audio ? "bg-white/20 hover:bg-white/30" : "bg-red-600 hover:bg-red-700")}
          onClick={() => stream ? void open({...choice, audio: !choice.audio}) : setChoice({...choice, audio: !choice.audio})}>{choice.audio ? <Mic className="size-5" aria-hidden="true" /> : <MicOff className="size-5" aria-hidden="true" />}</button>
        <button type="button" aria-pressed={choice.video} aria-label={choice.video ? "Join with camera off" : "Join with camera on"} className={cn(round, choice.video ? "bg-white/20 hover:bg-white/30" : "bg-red-600 hover:bg-red-700")}
          onClick={() => stream ? void open({...choice, video: !choice.video}) : setChoice({...choice, video: !choice.video})}>{choice.video ? <Camera className="size-5" aria-hidden="true" /> : <CameraOff className="size-5" aria-hidden="true" />}</button>
      </div>
    </div>
    {stream && hasVideo && <BackgroundPicker value={background} busy={preview.busy} onChange={id => { rememberBackground(id); setBackground(id); }} />}
    {preview.failed && <p role="alert" className="text-sm text-destructive">{BACKGROUND_PROBLEM} Choose another one, or none.</p>}
    {problem && <p role="alert" className="text-sm text-destructive">{problem} You can still join.</p>}
    {stream && choice.audio && <MicLevel stream={stream} />}
    {stream && <div className="grid gap-3 sm:grid-cols-2">
      {picker("audioinput", "Microphone", choice.microphoneId, "microphoneId")}
      {picker("videoinput", "Camera", choice.cameraId, "cameraId")}
      {canChooseSpeaker() && picker("audiooutput", "Speaker", choice.speakerId, "speakerId")}
    </div>}
    {children}
    <Button size="lg" className="h-11 w-full" disabled={busy || disabled} onClick={join}>{busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Video aria-hidden="true" />}{joinLabel}</Button>
  </div>;
}
