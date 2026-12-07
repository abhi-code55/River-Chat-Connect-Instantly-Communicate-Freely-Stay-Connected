import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  EXAMPLE_PROMPTS,
  RESPONSE_STYLES,
  type ResponseStyleId,
} from '../config/constants';
import { BrandMark } from './BrandMark';

interface WelcomeScreenProps {
  firstName: string;
  activeStyle: ResponseStyleId;
  saveHistory: boolean;
  onSelectStyle: (style: ResponseStyleId) => Promise<void>;
  onSelectPrompt: (prompt: string, recommendedStyle: ResponseStyleId) => Promise<void>;
}

export function WelcomeScreen({
  firstName,
  activeStyle,
  saveHistory,
  onSelectStyle,
  onSelectPrompt,
}: WelcomeScreenProps) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-10 sm:px-6">
      <div className="mb-8">
        <BrandMark size="lg" className="mb-5" />
        <h1 className="font-display text-2xl font-semibold tracking-tight text-balance text-slate-900 sm:text-3xl dark:text-slate-100">
          {firstName ? `Good to see you, ${firstName}.` : 'What can we work on today?'}
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-[15px] dark:text-slate-400">
          Ask questions, analyze images or documents, debug code, or draft ideas with context-aware Gemini streaming.
          {!saveHistory && ' Private session active — chat history saving is turned off in Settings.'}
        </p>
      </div>

      {/* Functional interactive response style tabs */}
      <div className="mb-6">
        <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          Response style
        </p>
        <div className="flex flex-wrap gap-1.5">
          {RESPONSE_STYLES.map((style) => {
            const isSelected = activeStyle === style.id;
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => void onSelectStyle(style.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  isSelected
                    ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-[#262E3D] dark:bg-[#141820] dark:text-slate-300 dark:hover:bg-[#1A202B]'
                }`}
              >
                {style.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2x2 Example Prompt Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {EXAMPLE_PROMPTS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => void onSelectPrompt(item.prompt, item.recommendedStyle)}
            className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-teal-600/50 hover:bg-slate-50/70 dark:border-[#232936] dark:bg-[#141820] dark:hover:border-teal-500/50 dark:hover:bg-[#181E28]"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                  {item.category}
                </span>
                <ArrowUpRight className="h-4 w-4 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-teal-700 dark:group-hover:text-teal-400" />
              </div>
              <h2 className="mt-1.5 font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {item.title}
              </h2>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {item.prompt}
              </p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
