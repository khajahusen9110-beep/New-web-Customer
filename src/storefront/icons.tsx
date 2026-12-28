// The icons of the shop websites by name, so that categories.ts can stay plain data.
import {
  Apple, Armchair, Award, Baby, Backpack, BadgeCheck, Banana, Banknote, Bath, BedDouble, Beef, Bell, Bike, Bone, BookOpen, Briefcase, Brush, Cable,
  Cake, CakeSlice, CalendarClock, Camera, Candy, Car, Carrot, Cat, Cherry, ChevronRight, Citrus, Clock, Coffee, Cog, Cookie, CookingPot, Croissant,
  Crown, Dog, Drill, Droplet, Droplets, Drumstick, Dumbbell, Egg, Eye, Fan, FileText, Fish, Flame, Flower, Flower2, Footprints, Frame, Fuel,
  Gamepad2, Gem, Gift, Glasses, Hammer, Hand, Handbag, Headphones, Heart, Home, IceCreamBowl, IceCreamCone, Image, Lamp, Laptop, Leaf, Lightbulb,
  Luggage, MessageCircle, Milk, NotebookPen, Nut, Package, PaintRoller, Palette, PartyPopper, PawPrint, Pencil, Plug, Printer, Receipt, RefreshCw,
  Ruler, Scale, Scissors, Search, Settings, Share2, ShieldCheck, Shirt, ShoppingBag, ShoppingBasket, ShowerHead, Smartphone, Snowflake, Sofa,
  Sparkles, Speaker, SprayCan, Sprout, Star, Sticker, Table, Toilet, ToyBrick, Tractor, Trash2, Trophy, Truck, Tv, Upload, Utensils, Volleyball,
  Wallet, WashingMachine, Watch, Wheat, Wrench, Zap,
} from 'lucide-react';
import type { LucideProps } from 'lucide-react';

export const ICONS = {
  Apple, Armchair, Award, Baby, Backpack, BadgeCheck, Banana, Banknote, Bath, BedDouble, Beef, Bell, Bike, Bone, BookOpen, Briefcase, Brush, Cable,
  Cake, CakeSlice, CalendarClock, Camera, Candy, Car, Carrot, Cat, Cherry, ChevronRight, Citrus, Clock, Coffee, Cog, Cookie, CookingPot, Croissant,
  Crown, Dog, Drill, Droplet, Droplets, Drumstick, Dumbbell, Egg, Eye, Fan, FileText, Fish, Flame, Flower, Flower2, Footprints, Frame, Fuel,
  Gamepad2, Gem, Gift, Glasses, Hammer, Hand, Handbag, Headphones, Heart, Home, IceCreamBowl, IceCreamCone, Image, Lamp, Laptop, Leaf, Lightbulb,
  Luggage, MessageCircle, Milk, NotebookPen, Nut, Package, PaintRoller, Palette, PartyPopper, PawPrint, Pencil, Plug, Printer, Receipt, RefreshCw,
  Ruler, Scale, Scissors, Search, Settings, Share2, ShieldCheck, Shirt, ShoppingBag, ShoppingBasket, ShowerHead, Smartphone, Snowflake, Sofa,
  Sparkles, Speaker, SprayCan, Sprout, Star, Sticker, Table, Toilet, ToyBrick, Tractor, Trash2, Trophy, Truck, Tv, Upload, Utensils, Volleyball,
  Wallet, WashingMachine, Watch, Wheat, Wrench, Zap,
};

/** An icon by its name; the basket when the name is not known. */
export function Icon({ name, ...p }: LucideProps & { name: string }) {
  const I = ICONS[name as keyof typeof ICONS] ?? ICONS.ShoppingBasket;
  return <I aria-hidden="true" {...p} />;
}
