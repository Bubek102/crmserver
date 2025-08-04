
import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { KlientList } from '@/components/klienci/KlientList';
import AddKlientForm from '@/components/klienci/AddKlientForm';

const Klienci: React.FC = () => {
  return (
    <Routes>
      <Route index element={<KlientList />} />
      <Route path="nowy" element={<AddKlientForm />} />
      <Route path=":id" element={<div>Szczegóły klienta</div>} />
    </Routes>
  );
};

export default Klienci;
