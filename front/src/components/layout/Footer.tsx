import { LogoMark } from '../navigation/icons'

export function Footer() {
  return <footer className="border-t border-slate-200 bg-white">
    <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-6 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <LogoMark />
        <div>
          <p className="font-bold text-slate-900">Aterriz<span className="text-sky-700">AR</span></p>
          <p>Paquetes de viaje con vuelo y hotel</p>
        </div>
      </div>
      <p>© {new Date().getFullYear()} AterrizAR</p>
    </div>
  </footer>
}
