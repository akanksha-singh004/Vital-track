
'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useAuth } from '../../hooks/use-auth';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { useToast } from '../../hooks/use-toast';
import { Logo } from '../../components/icons';
import { Loader, Mail } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/card';

const loginSchema = z.object({
  email: z.string().email({ message: 'Invalid email address' }),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const { sendSignInLink } = useAuth();
  const { toast } = useToast();

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
    },
  });

  const onSubmit = async (data: LoginFormValues) => {
    setIsLoading(true);
    try {
      await sendSignInLink(data.email);
      window.localStorage.setItem('emailForSignIn', data.email);
      setEmailSent(true);
    } catch (error: any) {
      console.error(error);
      toast({
        title: 'Error Sending Link',
        description: error.message || 'An unknown error occurred.',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="text-center">
          <div className='flex justify-center items-center mb-4'>
            <Logo className="size-12 text-primary" />
          </div>
          <CardTitle className="text-2xl">Welcome to VitalTrack</CardTitle>
          <CardDescription>
            {emailSent
              ? 'A sign-in link has been sent to your email.'
              : 'Enter your email to receive a magic link to sign in.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {emailSent ? (
            <div className="text-center">
              <Mail className="mx-auto h-12 w-12 text-green-500" />
              <p className="mt-4 text-muted-foreground">
                Please check your inbox and click the link in the email to complete your sign-in. You can close this tab.
              </p>
            </div>
          ) : (
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="m@example.com"
                  {...form.register('email')}
                  disabled={isLoading}
                />
                {form.formState.errors.email && (
                  <p className="text-sm text-destructive">{form.formState.errors.email.message}</p>
                )}
              </div>
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? <Loader className="animate-spin" /> : <Mail />}
                {isLoading ? 'Sending Link...' : 'Send Sign-in Link'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
