import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Session } from "./routes/Session";
import { Sessions } from "./routes/Sessions";
import { Settings } from "./routes/Settings";
import { Welcome } from "./routes/Welcome";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Welcome />} />
        <Route path="/sessions" element={<Sessions />} />
        <Route path="/s/:id" element={<Session />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/demo" element={<Session demo />} />
        <Route path="*" element={<Welcome />} />
      </Routes>
    </BrowserRouter>
  );
}
