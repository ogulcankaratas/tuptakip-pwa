import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

export const PrivacyPage: React.FC = () => {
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
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Gizlilik Politikası / Privacy Policy
            </h1>
            <p className="text-xs font-medium text-slate-500 mt-0.5">
              TüpTakip (`tuptakip.app`) • Son güncelleme: 23 Aralık 2026
            </p>
          </div>
        </div>

        <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
          <h2 className="text-base font-extrabold text-slate-900">1. Genel Bakış</h2>
          <p>
            TüpTakip, medikal ve endüstriyel gaz tüplerinin QR kod, Data Matrix ve barkod tabanlı
            envanter, basınç/ağırlık ölçümü, depo transferi ve dolum ikmal takibini sağlayan bir
            operasyon uygulamasıdır.
          </p>
        </section>

        <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
          <h2 className="text-base font-extrabold text-slate-900">2. Kamera Erişimi</h2>
          <p>
            Uygulama, yalnızca tüplerin üzerindeki QR kod, Data Matrix ve barkod etiketlerini okumak
            amacıyla cihaz kamerasına erişim ister. Kamera görüntüsü cihaz üzerinde anlık olarak
            işlenir; <strong>hiçbir fotoğraf veya video kaydedilmez, saklanmaz ve üçüncü taraflara
            gönderilmez.</strong>
          </p>
        </section>

        <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
          <h2 className="text-base font-extrabold text-slate-900">3. Toplanan Veriler ve Takip</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>Kişisel kullanıcı hesabı, kimlik bilgisi, konum takibi veya reklam kimliği toplanmaz.</li>
            <li>Uygulamada yalnızca operasyonel tüp kayıtları (tüp kodu, gaz türü, basınç/ağırlık ölçümü, lokasyon, transfer ve dolum kayıtları) güvenli HTTPS bağlantısı üzerinden bulut veritabanında (Cloudflare D1) saklanır.</li>
            <li>Üçüncü parti reklam ağı, veri komisyoncusu veya davranışsal takip (tracking) SDK&apos;sı kullanılmaz.</li>
          </ul>
        </section>

        <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
          <h2 className="text-base font-extrabold text-slate-900">4. İletişim</h2>
          <p>
            Gizlilik politikası veya veri silme talepleri için bizimle iletişime geçebilirsiniz:{' '}
            <a
              href="mailto:ogulcankaratas185@gmail.com"
              className="font-bold text-sky-700 underline"
            >
              ogulcankaratas185@gmail.com
            </a>
          </p>
        </section>

        <hr className="border-slate-200" />

        <section className="space-y-2 text-xs text-slate-600 leading-relaxed">
          <h2 className="text-sm font-extrabold text-slate-900">English Summary</h2>
          <p>
            <strong>TüpTakip</strong> is a gas cylinder QR/barcode inventory and consumption tracking
            application. Camera access is used exclusively on-device to scan QR codes, Data Matrix
            codes, and barcodes on cylinder labels; no photos or videos are recorded, stored, or
            transmitted. TüpTakip does not collect personal user data, does not require user
            tracking, and does not share data with third-party advertisers. Operational cylinder
            inventory records are synchronized over HTTPS via Cloudflare Workers and D1. For support
            or privacy requests, contact{' '}
            <a
              href="mailto:ogulcankaratas185@gmail.com"
              className="font-bold text-sky-700 underline"
            >
              ogulcankaratas185@gmail.com
            </a>
            .
          </p>
        </section>
      </article>
    </div>
  );
};
