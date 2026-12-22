/* Car Repair Wala customer reviews only. How to add one: docs/HOW_TO_UPDATE.md, section 3.
   Google reviews: copied word for word from our own Google listing, all of them, newest first (source:"Google").
   Website feedback: only with the customer's permission (consent:true).
   The profile button follows business.googleBusinessProfileUrl in config.js;
   googleProfileUrl is an optional override. googleReviewUrl requires
   an actual Car Repair Wala Ask for reviews link; do not invent a Place ID.
*/
(function(root){
 // snapshot = the rating and count shown on the Car Repair Wala Google listing on the date in asOf.
 // Update all three together, with the items below.
 const REVIEWS={showSamples:false,googleReviewUrl:null,googleProfileUrl:null,snapshot:{rating:5.0,count:5,asOf:"22 Dec 2026",businessName:"Car Repair Wala",source:"Google Maps listing"},items:[
  {"name": "shashank kasture", "rating": 5, "text": "Brought my car in for servicing and had a really smooth experience. The team took the time to explain what actually needed fixing, without pushing unnecessary add ons. The pricing was very good, and they had the car ready on time as they promised. best experience.\"", "source": "Google", "isSample": false, "approved": true},
  {"name": "Arun", "rating": 5, "text": "Had a really good experience with this garage. The staff is friendly, professional and genuinely helpful. They take the time to understand the problem, explain things clearly and don't suggest unnecessary repairs. The work was done properly and everything was handled smoothly. It's hard to find a garage you can trust, but this place definitely gives you that confidence. Would happily recommend them to anyone looking for reliable car repair and servicing.", "source": "Google", "isSample": false, "approved": true},
  {"name": "Sudhir Singh", "rating": 5, "service": "Vehicle body and trim repair", "text": "Best car service in Indore! Pickup aur drop bahut smooth tha aur staff bhi kaafi polite hai", "source": "Google", "isSample": false, "approved": true},
  {"name": "subham singh", "rating": 5, "text": "Very happy with the service at Car Repair Wala. The staff was helpful, fixed the exact issue without adding unnecessary charges, and delivered the car on time. Honest pricing and great work. Highly recommended!", "source": "Google", "isSample": false, "approved": true},
  {"name": "Sanu Rathore", "rating": 5, "text": "They provide good service in minimal cost", "source": "Google", "isSample": false, "approved": true}
 ]};
 if(typeof module!=='undefined'&&module.exports)module.exports=REVIEWS;
 else root.CMI_REVIEWS=REVIEWS;
})(typeof window!=='undefined'?window:this);
