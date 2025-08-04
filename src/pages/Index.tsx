// Update this page (the content is just a fallback if you fail to update the page)
import React, { useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';

const Profil: React.FC = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const token = localStorage.getItem('auth_token');
      const res = await fetch('/api/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ oldPassword, newPassword })
      });
      const data = await res.json();
      if (res.ok) {
        toast({ title: 'Sukces', description: data.message });
        setOldPassword('');
        setNewPassword('');
      } else {
        toast({ title: 'Błąd', description: data.error || 'Nie udało się zmienić hasła', variant: 'destructive' });
      }
    } catch (err) {
      toast({ title: 'Błąd', description: 'Wystąpił błąd podczas zmiany hasła', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  if (!user) return <div>Brak danych użytkownika.</div>;

  return (
    <div className="max-w-md mx-auto mt-10 p-6 bg-white rounded shadow">
      <h2 className="text-2xl font-bold mb-4">Profil użytkownika</h2>
      <div className="mb-4">
        <div><strong>Imię:</strong> {user.imie}</div>
        <div><strong>Nazwisko:</strong> {user.nazwisko}</div>
        <div><strong>Email:</strong> {user.email}</div>
        <div><strong>Rola:</strong> {user.rola}</div>
      </div>
      <form onSubmit={handleChangePassword} className="space-y-4">
        <div>
          <label className="block mb-1 font-medium">Stare hasło</label>
          <Input type="password" value={oldPassword} onChange={e => setOldPassword(e.target.value)} required />
        </div>
        <div>
          <label className="block mb-1 font-medium">Nowe hasło</label>
          <Input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required />
        </div>
        <Button type="submit" disabled={loading} className="w-full">
          {loading ? 'Zmiana hasła...' : 'Zmień hasło'}
        </Button>
      </form>
    </div>
  );
};

export default Profil;
