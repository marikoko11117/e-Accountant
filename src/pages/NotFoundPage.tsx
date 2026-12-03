import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Compass, Home } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export const NotFoundPage: React.FC = () => {
  const { t } = useLanguage();
  const navigate = useNavigate();

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6">
      <div className="max-w-md w-full neo-card rounded-3xl p-8 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center bg-brand-500/10 text-brand-600 dark:text-brand-400 border border-brand-500/20">
          <Compass className="w-7 h-7" />
        </div>

        <div className="space-y-1.5">
          <span className="font-mono text-xs font-bold text-brand-600 dark:text-brand-400">
            404
          </span>
          <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
            {t('notFound.title')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {t('notFound.desc')}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="neo-btn inline-flex items-center space-x-2 px-4 py-2.5 text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('notFound.goBack')}</span>
          </button>
          <Link
            to="/shelf"
            className="neo-btn-primary inline-flex items-center space-x-2 px-5 py-2.5 text-xs font-bold"
          >
            <Home className="w-4 h-4" />
            <span>{t('notFound.goHome')}</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NotFoundPage;
