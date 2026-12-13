import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Dashboard from './pages/Dashboard.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Dashboard />} />
        {/* TODO: /login, /register, /monitors/:id, /status/:slug */}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
