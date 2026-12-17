import { BrowserRouter, Route, Routes } from "react-router-dom";
import { LandingPage } from "./landing/LandingPage";
import { Docs, DocsNotFound } from "./routes/Docs";
import { Session } from "./routes/Session";
import { Sessions } from "./routes/Sessions";
import { Settings } from "./routes/Settings";
import { Welcome } from "./routes/Welcome";

const routeBase = import.meta.env.BASE_URL.replace(/\/$/, "") || "/";
const publicSite = import.meta.env.VITE_PUBLIC_SITE === "1";
const homeElement = publicSite ? <LandingPage /> : <Welcome />;

export default function App() {
  return (
    <BrowserRouter basename={routeBase}>
      <Routes>
        <Route path="/" element={homeElement} />
        <Route path="/sessions" element={<Sessions />} />
        <Route path="/s/:id" element={<Session />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/demo" element={<Session demo />} />
        <Route path="/docs" element={<Docs page="overview" />} />
        <Route
          path="/docs/architecture"
          element={<Docs page="architecture" />}
        />
        <Route path="/docs/install" element={<Docs page="install" />} />
        <Route path="/docs/usage" element={<Docs page="usage" />} />
        <Route path="/docs/security" element={<Docs page="security" />} />
        <Route path="/docs/scope" element={<Docs page="scope" />} />
        <Route path="/docs/*" element={<DocsNotFound />} />
        <Route path="*" element={homeElement} />
      </Routes>
    </BrowserRouter>
  );
}
