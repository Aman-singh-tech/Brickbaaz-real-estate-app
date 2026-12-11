"use client";

import { useId, useState } from "react";
import { btn } from "@/components/ui";

const defaults = { amount: 6000000, rate: 8.5, years: 15 };
const money = value => `₹${Math.round(value).toLocaleString("en-IN")}`;
const controls = [
  { key: "amount", label: "Loan amount", min: 100000, max: 50000000, step: 10000, show: money, low: "₹1 lakh", high: "₹5 crore" },
  { key: "years", label: "Loan tenure (Years)", min: 1, max: 40, step: 1, show: value => `${value} ${value === 1 ? "year" : "years"}`, low: "1 year", high: "40 years" },
  { key: "rate", label: "Interest rate (% p.a.)", min: 0, max: 20, step: 0.05, show: value => `${Number(value.toFixed(2))}%`, low: "0%", high: "20%" },
];

export default function HomeLoanCalculator() {
  const id = useId();
  const [values, setValues] = useState(defaults);
  const months = values.years * 12;
  const rate = values.rate / 1200;
  const monthly = rate === 0 ? values.amount / months : values.amount * rate / -Math.expm1(-months * Math.log1p(rate));
  const total = monthly * months;
  const interest = Math.max(0, total - values.amount);
  return (
    <div className="overflow-hidden rounded-[28px] border border-line bg-white shadow-sm">
      <div className="grid md:grid-cols-2">
        <div className="space-y-8 p-6 md:p-9">
          {controls.map(({ key, label, min, max, step, show, low, high }) => (
            <div key={key}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={`${id}-${key}`} className="text-sm font-semibold">{label}</label>
                <output htmlFor={`${id}-${key}`} className="text-base font-extrabold text-brand">{show(values[key])}</output>
              </div>
              <input id={`${id}-${key}`} type="range" min={min} max={max} step={step} value={values[key]} aria-valuetext={show(values[key])}
                onChange={event => setValues(previous => ({ ...previous, [key]: Number(event.target.value) }))}
                className="h-8 w-full cursor-pointer accent-brand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand" />
              <div className="mt-1 flex justify-between text-xs text-mute"><span>{low}</span><span>{high}</span></div>
            </div>
          ))}
          <button type="button" onClick={() => setValues(defaults)} className={btn("soft", "w-full md:w-auto")}>Reset</button>
        </div>
        <div className="rounded-t-[28px] bg-navy p-6 text-white md:rounded-l-[40px] md:rounded-tr-none md:p-9">
          <p className="text-sm text-white/75">Monthly EMI</p>
          <p className="mt-3 break-words text-4xl font-extrabold tracking-tight md:text-5xl" data-monthly-emi>{money(monthly)}</p>
          <dl className="mt-7 text-sm">
            {[["Loan amount", values.amount], ["Total interest", interest], ["Total payable", total]].map(([label, value]) => (
              <div key={label} className="flex flex-wrap items-center justify-between gap-2 border-t border-white/20 py-4">
                <dt className="text-white/75">{label}</dt><dd className="text-base font-bold">{money(value)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-5 text-xs leading-6 text-white/65">Move the sliders to update your estimate instantly. Fixed-rate estimate; fees, insurance and rate changes are excluded. Actual terms depend on your lender.</p>
        </div>
      </div>
    </div>
  );
}
