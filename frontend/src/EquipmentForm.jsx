import { formValues } from './api.js';
import { CATEGORIES, Options } from './labels.jsx';

export default function EquipmentForm({ item = {}, submitLabel, onSubmit }) {
  return (
    <form className="panel grid" onSubmit={(event) => onSubmit(formValues(event))}>
      <label>Nom<input name="name" defaultValue={item.name} maxLength={100} required /></label>
      <label>
        Catégorie
        <select name="category" defaultValue={item.category}><Options labels={CATEGORIES} /></select>
      </label>
      <label>N° de série<input name="serial_number" defaultValue={item.serial_number} maxLength={100} required /></label>
      <label>Emplacement<input name="location" defaultValue={item.location} maxLength={100} required /></label>
      <label>Date d'achat<input name="purchase_date" type="date" defaultValue={item.purchase_date ?? ''} /></label>
      <button type="submit">{submitLabel}</button>
    </form>
  );
}
