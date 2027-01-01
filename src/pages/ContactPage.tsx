import React, { useState } from 'react';
import { PageId } from '../types';
import { useAdmin } from '../context/AdminContext';
import { useSite } from '../context/SiteContext';
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  PageHeader,
  PageSection,
  Textarea,
} from '@/components/ui';
import { MapPin, Phone, Mail, Clock, Send, CheckCircle2, MessageCircle } from 'lucide-react';
import { toTelHref } from '../utils/phone';

interface ContactPageProps {
  setCurrentPage: (page: PageId) => void;
}

export const ContactPage: React.FC<ContactPageProps> = ({ setCurrentPage }) => {
  const { companyInfo, addContactMessage } = useAdmin();
  const { siteSettings } = useSite();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: ''
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    addContactMessage({
      name: formData.name.trim(),
      email: formData.email.trim(),
      phone: formData.phone.trim(),
      subject: formData.subject.trim(),
      message: formData.message.trim()
    });

    setTimeout(() => {
      setIsSubmitting(false);
      setIsSubmitted(true);
      setFormData({
        name: '',
        email: '',
        phone: '',
        subject: '',
        message: ''
      });
    }, 500);
  };

  return (
    <div className="bg-transparent min-h-screen">
      <PageHeader
        title="যোগাযোগ করুন"
        description="হজ্ব, ওমরাহ, ভিসা বা যেকোনো ভ্রমণের বিষয়ে বিস্তারিত জানতে আমাদের সাথে যোগাযোগ করুন।"
        currentLabel="যোগাযোগ"
        onHomeClick={() => {
          setCurrentPage('home');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Contact Info Cards */}
      <PageSection muted>
        <div className="text-center max-w-2xl mx-auto mb-10 space-y-1.5">
          <span className="text-xs font-semibold text-gold-ink tracking-wide block">
            মুত্তাকী হজ্ব ও কন্সাল্টেন্সি
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold text-primary">
            আজই যোগাযোগ করুন
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="p-7 text-center items-center gap-3 hover:border-accent/70 transition-colors">
            <div className="w-12 h-12 rounded-xl bg-primary text-accent flex items-center justify-center">
              <MapPin className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">অফিসের ঠিকানা</h3>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
              {companyInfo.address}
              <span className="block text-xs mt-1">{siteSettings.domain}</span>
            </p>
            <div className="pt-1 text-xs text-gold-ink font-semibold flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>সকাল ৯:০০ - রাত ৮:০০ (শনি-বৃহস্পতি)</span>
            </div>
          </Card>

          <Card className="p-7 text-center items-center gap-3 hover:border-accent/70 transition-colors">
            <div className="w-12 h-12 rounded-xl bg-primary text-accent flex items-center justify-center">
              <Phone className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">যোগাযোগের তথ্য</h3>
            <div className="space-y-1 text-sm font-semibold text-foreground tabular-nums">
              <p>
                <a href={toTelHref(companyInfo.phone1, companyInfo.phone1Display)} className="hover:text-gold-ink transition-colors">
                  {companyInfo.phone1Display}
                </a>
              </p>
              <p>
                <a href={toTelHref(companyInfo.phone2, companyInfo.phone2Display)} className="hover:text-gold-ink transition-colors">
                  {companyInfo.phone2Display}
                </a>
              </p>
            </div>
            <Button asChild variant="outline" size="sm" className="mt-1">
              <a
                href={companyInfo.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-700"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>হোয়াটসঅ্যাপে নক দিন</span>
              </a>
            </Button>
          </Card>

          <Card className="p-7 text-center items-center gap-3 hover:border-accent/70 transition-colors">
            <div className="w-12 h-12 rounded-xl bg-primary text-accent flex items-center justify-center">
              <Mail className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">ইমেইল করুন</h3>
            <p className="text-sm">
              <a
                href={`mailto:${companyInfo.email}`}
                className="font-semibold text-foreground hover:text-gold-ink transition-colors"
              >
                {companyInfo.email}
              </a>
            </p>
            <span className="text-xs text-muted-foreground">
              ২৪ ঘণ্টার মধ্যে উত্তর প্রদান করা হয়
            </span>
          </Card>
        </div>
      </PageSection>

      {/* Contact Form & Google Map Section */}
      <PageSection bordered>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Contact Form */}
          <Card className="lg:col-span-6 bg-background">
            <CardHeader>
              <CardTitle className="text-2xl text-primary">আমাদেরকে বার্তা দিন</CardTitle>
              <CardDescription>
                আপনার নাম, যোগাযোগ ও বার্তা লিখুন। আমাদের প্রতিনিধি অতি দ্রুত আপনার সাথে যোগাযোগ করবেন।
              </CardDescription>
            </CardHeader>
            <CardContent className="pb-6">
              {isSubmitted ? (
                <Alert variant="success" className="text-center flex flex-col items-center gap-3 p-6">
                  <CheckCircle2 className="w-10 h-10 text-emerald-700" />
                  <AlertTitle className="text-lg text-emerald-950">
                    ধন্যবাদ! আপনার বার্তা সফলভাবে পাঠানো হয়েছে।
                  </AlertTitle>
                  <AlertDescription className="text-emerald-800">
                    আমরা আপনার বার্তা পর্যালোচনা করে শীঘ্রই যোগাযোগ করব, ইনশাআল্লাহ।
                  </AlertDescription>
                  <Button size="sm" onClick={() => setIsSubmitted(false)} className="mt-1">
                    আরেকটি বার্তা পাঠান
                  </Button>
                </Alert>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="contact-name">আপনার নাম *</Label>
                    <Input
                      id="contact-name"
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="আপনার নাম লিখুন..."
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="contact-phone">মোবাইল নম্বর *</Label>
                      <Input
                        id="contact-phone"
                        type="tel"
                        required
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        placeholder="০১৭xxxxxxxx"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="contact-email">ইমেইল এড্রেস (ঐচ্ছিক)</Label>
                      <Input
                        id="contact-email"
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="example@mail.com"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-subject">বিষয় *</Label>
                    <Input
                      id="contact-subject"
                      type="text"
                      required
                      value={formData.subject}
                      onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                      placeholder="যেমনঃ ওমরাহ প্যাকেজ বা ভিসা সম্পর্কে তথ্য"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-message">এখানে লিখুন.. *</Label>
                    <Textarea
                      id="contact-message"
                      required
                      rows={4}
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      placeholder="আপনার প্রশ্ন বা প্রয়োজনীয় বিস্তারিত বিবরণ লিখুন..."
                    />
                  </div>

                  <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
                    {isSubmitting ? (
                      <span>পাঠানো হচ্ছে...</span>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>বার্তা পাঠান</span>
                      </>
                    )}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>

          {/* Google Maps Embed */}
          <Card className="lg:col-span-6 overflow-hidden gap-0">
            <div className="p-4 bg-primary text-primary-foreground flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="w-4 h-4 text-accent shrink-0" />
                <span className="text-xs sm:text-sm font-semibold truncate">
                  মদিনা শপিং কমপ্লেক্স, দুপচাঁচিয়া, বগুড়া
                </span>
              </div>
              <a
                href="https://maps.google.com/?q=24.875136,89.173564"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-accent hover:underline shrink-0"
              >
                গুগল ম্যাপে খুলুন ↗
              </a>
            </div>
            <div className="w-full h-80 sm:h-96 lg:h-[480px]">
              <iframe
                src={companyInfo.mapEmbedUrl}
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                title="মুত্তাকী হজ্ব ও কন্সাল্টেন্সি অফিস অবস্থান"
              />
            </div>
          </Card>
        </div>
      </PageSection>
    </div>
  );
};
