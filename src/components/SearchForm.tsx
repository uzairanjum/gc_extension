import React, { useState } from 'react';

interface SearchFormProps {
  onSearch: (category: string, location: string) => void;
  isLoading: boolean;
}

export const SearchForm: React.FC<SearchFormProps> = ({ onSearch, isLoading }) => {
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (category.trim() && location.trim()) {
      onSearch(category.trim(), location.trim());
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <div className="form-group">
        <label htmlFor="category">Business Category</label>
        <input
          id="category"
          type="text"
          placeholder="e.g., Restaurants, Coffee Shops, Hotels"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          disabled={isLoading}
        />
      </div>

      <div className="form-group">
        <label htmlFor="location">Location</label>
        <input
          id="location"
          type="text"
          placeholder="e.g., San Francisco, CA"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          disabled={isLoading}
        />
      </div>

      <button type="submit" disabled={isLoading || !category.trim() || !location.trim()}>
        {isLoading ? (
          <>
            <span className="spinner"></span>
            Scraping...
          </>
        ) : (
          'Search & Scrape'
        )}
      </button>
    </form>
  );
};
