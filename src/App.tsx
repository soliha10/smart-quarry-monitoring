import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { DemoRunner } from "@/demo/DemoRunner";
import { useLocale } from "@/i18n";
import { Shell } from "@/layout/Shell";
import { Dashboard } from "@/pages/Dashboard";
import { Equipment } from "@/pages/Equipment";
import { Journal } from "@/pages/Journal";
import { Login } from "@/pages/Login";
import { MapPage } from "@/pages/MapPage";
import { Model } from "@/pages/Model";
import { Safety } from "@/pages/Safety";
import { Surveys } from "@/pages/Surveys";
import { Volumes } from "@/pages/Volumes";
import { Runner } from "@/sim/Runner";
import { prebake } from "@/quarry/bake";
import { useApp } from "@/store/app";

/** The 3D page reads its initial view from the query, so a new query remounts it. */
function ModelRoute() {
  const loc = useLocation();
  return <Model key={loc.search} />;
}

export function App() {
  const user = useApp((s) => s.user);
  const locale = useLocale();
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  // bake the 3D textures and orthophotos in the background as soon as someone is signed in
  useEffect(() => {
    if (user) prebake();
  }, [user]);
  return (
    <BrowserRouter>
      <Runner />
      <Toaster theme="dark" position="top-right" richColors />
      {user ? (
        <>
          <DemoRunner />
          <Routes>
            <Route element={<Shell />}>
              <Route index element={<Dashboard />} />
              <Route path="map" element={<MapPage />} />
              <Route path="surveys" element={<Surveys />} />
              <Route path="model" element={<ModelRoute />} />
              <Route path="volumes" element={<Volumes />} />
              <Route path="equipment" element={<Equipment />} />
              <Route path="safety" element={<Safety />} />
              <Route path="journal" element={<Journal />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </>
      ) : (
        <Routes>
          <Route path="*" element={<Login />} />
        </Routes>
      )}
    </BrowserRouter>
  );
}
