import { Clock } from 'lucide-react';

export default function App() {
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl bg-white p-8 shadow-sm border border-slate-200 text-center space-y-3">
        <div className="mx-auto w-12 h-12 rounded-xl bg-teal-600 text-white flex items-center justify-center">
          <Clock className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">Vaktinde</h1>
        <p className="text-sm text-slate-600">
          Proje iskeleti hazır. Sıradaki aşamada ilaç kataloğu ve kısıt çözücü motor eklenecek.
        </p>
      </div>
    </main>
  );
}
