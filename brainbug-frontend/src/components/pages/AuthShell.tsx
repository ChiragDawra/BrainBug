import type { ReactNode } from 'react';
import { Brain } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';

/** Shared frame for the sign-in and sign-up pages. */
export function AuthShell({
  title,
  subtitle,
  cardTitle,
  cardDescription,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  cardTitle: string;
  cardDescription: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="min-h-[calc(100vh-180px)] flex items-center justify-center py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gradient-to-br from-cyan-500 to-purple-500 mb-4">
            <Brain className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-3xl mb-2">
            <span className="bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent">{title}</span>
          </h1>
          <p className="text-gray-400">{subtitle}</p>
        </div>
        <Card className="bg-[#161b22] border-gray-800">
          <CardHeader>
            <CardTitle className="text-white">{cardTitle}</CardTitle>
            <CardDescription className="text-gray-400">{cardDescription}</CardDescription>
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
        <div className="mt-6 text-center text-sm text-gray-400">{footer}</div>
      </div>
    </div>
  );
}

export const inputClass = 'pl-10 bg-[#0d1117] border-gray-700 text-white';

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-md px-3 py-2">
      {message}
    </p>
  );
}
