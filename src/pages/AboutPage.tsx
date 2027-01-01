import React from 'react';
import { PageId } from '../types';
import { useAdmin } from '../context/AdminContext';
import { BoardOfDirectorsSection } from '../components/BoardOfDirectorsSection';
import { Card, CardContent, PageHeader, PageSection } from '@/components/ui';
import {
  Sparkles,
  Building,
  ShieldCheck
} from 'lucide-react';

interface AboutPageProps {
  setCurrentPage: (page: PageId) => void;
  onOpenInquiry: (serviceId?: string) => void;
}

export const AboutPage: React.FC<AboutPageProps> = ({ setCurrentPage }) => {
  const { stats } = useAdmin();

  return (
    <div className="bg-transparent">
      <PageHeader
        title="আমাদের সম্পর্কে"
        description="অভিজ্ঞ নেতৃত্ব, স্বচ্ছ ব্যবস্থাপনা ও আন্তরিক সেবার মাধ্যমে পবিত্র হজ্ব, ওমরাহ ও ভ্রমণ সহায়তা।"
        currentLabel="আমাদের সম্পর্কে"
        onHomeClick={() => {
          setCurrentPage('home');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Interactive Leadership Team Section (Zoom-In / Corner Zoom-Out) */}
      <BoardOfDirectorsSection
        id="about-board-of-directors"
        sectionClassName="py-14 sm:py-18 bg-card"
      />

      {/* About Company Story */}
      <PageSection muted bordered>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-gold-ink tracking-wide">
              <Sparkles className="w-4 h-4 text-accent" />
              <span>আমাদের পথচলা</span>
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-primary leading-tight">
              আল্লাহ অসম্ভবকে সম্ভব করেন।
            </h2>
            <div className="text-foreground/85 text-sm sm:text-base leading-relaxed space-y-4">
              <p>
                আমাদের প্রতিষ্ঠান শুরু হয় অভিজ্ঞ ও নিষ্ঠাবান প্রতিষ্ঠাতা <strong>মোঃ রাজু মিয়া</strong>–এর নেতৃত্বে। তার দূরদর্শী দিকনির্দেশনায় আমরা দ্রুতই একটি নির্ভরযোগ্য ভ্রমণ ও ইমিগ্রেশন সেবা প্রতিষ্ঠান হিসেবে পরিচিতি লাভ করি।
              </p>
              <p>
                বর্তমানে তার সঙ্গে যুক্ত রয়েছেন দক্ষ ব্যবস্থাপনা পরিচালকবৃন্দ— <strong>মোঃ শাহাদাৎ হোসেন খন্দকার সাগর</strong>, <strong>এ কে এম সাদিকুল আলম</strong>, <strong>মোঃ তাহিনুর রহমান</strong>, <strong>মোঃ মেহেদি হাসান</strong>, <strong>মোঃ হাবিবুর রহমান সুজন</strong>, <strong>মোঃ মাহফুজুর রহমান রোকন</strong> এবং <strong>মোঃ মেহেদি হাসান শান্ত</strong>। তাঁরা সকলেই অভিজ্ঞতা, পেশাদারিত্ব ও আন্তরিকতার সঙ্গে গ্রাহকদের সর্বোচ্চ মানের সেবা প্রদানে প্রতিশ্রুতিবদ্ধ।
              </p>
              <p>
                আমরা বিশ্বাস করি, একটি সফল ভ্রমণের পেছনে রয়েছে নিখুঁত পরিকল্পনা ও দক্ষ ব্যবস্থাপনা। এই বিশ্বাসকে কেন্দ্র করে আমরা গড়ে তুলেছি এক ছাতার নিচে সমস্ত ভ্রমণ ও ইমিগ্রেশন সেবা — যার মধ্যে রয়েছে হজ্ব ও উমরাহ ব্যবস্থাপনা, আন্তর্জাতিক ও অভ্যন্তরীণ বিমান টিকিট বুকিং, হোটেল বুকিং নিশ্চিতকরণ, দেশি ও বিদেশি ট্যুর প্যাকেজ, বিশ্বের সকল দেশের জন্য ভিসা প্রসেসিং, পাসপোর্ট প্রক্রিয়াকরণ, জনশক্তি রপ্তানি সংক্রান্ত পরামর্শ ও সহায়তা, এবং ইমিগ্রেশন প্রক্রিয়ায় প্রয়োজনীয় দিকনির্দেশনা।
              </p>
              <p className="font-medium text-primary">
                আমাদের লক্ষ্য শুধুমাত্র সেবা প্রদান নয় — বরং আপনাকে একটি নির্ভরযোগ্য অভিজ্ঞতা উপহার দেওয়া, যেখানে আপনার প্রতিটি পদক্ষেপ হবে সহজ, সুরক্ষিত ও নিশ্চিন্ত।
              </p>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 bg-card px-4 py-2.5 rounded-lg border border-border text-sm font-medium text-foreground">
                <Building className="w-4 h-4 text-accent" />
                <span>দুপচাঁচিয়া, বগুড়া</span>
              </div>
              <div className="flex items-center gap-2 bg-card px-4 py-2.5 rounded-lg border border-border text-sm font-medium text-foreground">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                <span>শত শত সন্তুষ্ট যাত্রী</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="grid grid-cols-2 gap-4">
              {stats.map((stat, i) => (
                <Card
                  key={i}
                  className="text-center hover:border-accent/70 transition-colors"
                >
                  <CardContent className="p-6">
                    <span className="block text-3xl sm:text-4xl font-bold text-primary tabular-nums mb-1.5">
                      {stat.value}
                    </span>
                    <span className="block text-sm font-semibold text-foreground mb-0.5">
                      {stat.label}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {stat.sub}
                    </span>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>
      </PageSection>
    </div>
  );
};
