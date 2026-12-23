import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, HelpCircle, Mail, ShieldCheck } from 'lucide-react';

export const SupportPage: React.FC = () => {
  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="w-4 h-4" />
        Ana Sayfaya Dön
      </Link>

      <article className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-sky-50 border border-sky-200 text-sky-600 grid place-items-center shrink-0">
            <HelpCircle className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              TüpTakip Destek / Support
            </h1>
            <p className="text-xs font-medium text-slate-500 mt-0.5">
              Yardım, teknik destek ve geri bildirim kanalları
            </p>
          </div>
        </div>

        <section className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Mail className="w-5 h-5 text-sky-600 shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-500">Destek E-Posta</p>
              <a
                href="mailto:ogulcankaratas185@gmail.com"
                className="text-sm font-extrabold text-slate-900 hover:text-sky-700"
              >
                ogulcankaratas185@gmail.com
              </a>
            </div>
          </div>
          <Link
            to="/privacy"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            <ShieldCheck className="w-4 h-4 text-sky-600" />
            Gizlilik Politikası
          </Link>
        </section>

        <section className="space-y-3 text-sm text-slate-700 leading-relaxed">
          <h2 className="text-base font-extrabold text-slate-900">Sık Sorulanlar</h2>
          <div>
            <p className="font-bold text-slate-900">Kamera tarayıcı açılmıyor ne yapmalıyım?</p>
            <p className="text-xs text-slate-600 mt-0.5">
              iPhone&apos;da Ayarlar → TüpTakip → Kamera izninin açık olduğundan emin olun.
              Alternatif olarak tarama ekranının altındaki alandan tüp kodunu elle girebilirsiniz.
            </p>
          </div>
          <div>
            <p className="font-bold text-slate-900">Desteklenen kod formatları nelerdir?</p>
            <p className="text-xs text-slate-600 mt-0.5">
              QR Kod, Data Matrix, Code 128, Code 39 ve EAN-13 barkod formatları desteklenir.
            </p>
          </div>
          <div>
            <p className="font-bold text-slate-900">Veriler cihazlar arasında nasıl eşitlenir?</p>
            <p className="text-xs text-slate-600 mt-0.5">
              Tüm tüp ölçümleri, depo transferleri ve dolum kayıtları güvenli HTTPS üzerinden canlı
              bulut veritabanında saklanır ve tüm cihazlarda anında görünür.
            </p>
          </div>
        </section>
      </article>
    </div>
  );
};
