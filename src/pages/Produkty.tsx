import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { ProduktList } from '@/components/produkty/ProduktList';
import { ProduktDetails } from '@/components/produkty/ProduktDetails';
import AddProduktForm from '@/components/produkty/AddProduktForm';
import EditProduktForm from '@/components/produkty/EditProduktForm';

const Produkty: React.FC = () => {
  return (
    <Routes>
      <Route index element={<ProduktList />} />
      <Route path="nowy" element={<AddProduktForm />} />
      <Route path=":id/edycja" element={<EditProduktForm />} />
      <Route path=":id" element={<ProduktDetails />} />
    </Routes>
  );
};

export default Produkty;
