import { OdysseySplashScreen } from "@/components/OdysseySplashScreen";

export default function Loading() {
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#011412]">
      <OdysseySplashScreen statusText="Chargement d'Odyssée…" progress={25} />
    </div>
  );
}
